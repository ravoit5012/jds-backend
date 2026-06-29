import * as fs from 'fs';
import * as path from 'path';
import * as csv from 'csv-parse/sync';
import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const ROOT = path.resolve(__dirname, '../../../');
const COMPANIES_DIR = path.join(ROOT, 'leetcode-company-wise-problems-2022/companies');
const PROBLEMS_CSV = path.join(ROOT, 'leetcode-company-wise-problems-2022/data/leetcode_problems.csv');

function slugFromLink(link: string): string {
  return link.replace(/\/$/, '').split('/').pop() ?? link;
}

function normDifficulty(raw: string): 'Easy' | 'Medium' | 'Hard' | '' {
  const s = raw.trim().toLowerCase();
  if (s.startsWith('easy')) return 'Easy';
  if (s.startsWith('med')) return 'Medium';
  if (s.startsWith('hard')) return 'Hard';
  return '';
}

function readCsv(filePath: string): any[] {
  const content = fs.readFileSync(filePath, { encoding: 'utf8' });
  return csv.parse(content, { columns: true, skip_empty_lines: true, trim: true });
}

async function seedLeetcode() {
  const uri = process.env.MONGODB_URI;
  if (!uri) { console.error('MONGODB_URI not set'); process.exit(1); }

  console.log('Connecting to MongoDB...');
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 60000,
    connectTimeoutMS: 60000,
  });
  const db = conn.connection.db!;
  const collection = db.collection('leetcodeproblems');

  // Step 1: Build problem metadata (name → difficulty, solution) from problems CSV
  console.log('Loading problem metadata...');
  const problemsMeta: Record<string, { difficulty: string; solution: string }> = {};
  const metaRows = readCsv(PROBLEMS_CSV);
  for (const row of metaRows) {
    const link = (row.link || row.Link || '').trim().replace(/\/$/, '');
    if (!link) continue;
    problemsMeta[link] = {
      difficulty: normDifficulty(row.difficulty || row.Difficulty || ''),
      solution: (row.solution || '').trim(),
    };
  }
  console.log(`  ${Object.keys(problemsMeta).length} problems with metadata`);

  // Step 2: Read all company CSVs and aggregate per-problem data
  console.log('Reading company CSVs...');
  const problemMap: Map<string, {
    slug: string;
    name: string;
    link: string;
    difficulty: string;
    solution: string;
    companies: string[];
    occurrences: Record<string, number>;
    totalOccurrences: number;
  }> = new Map();

  const csvFiles = fs.readdirSync(COMPANIES_DIR).filter(f => f.endsWith('.csv'));
  console.log(`  Found ${csvFiles.length} company CSV files`);

  for (const file of csvFiles) {
    const company = file.replace('.csv', '');
    const rows = readCsv(path.join(COMPANIES_DIR, file));

    for (const row of rows) {
      const link = (row.problem_link || '').trim().replace(/\/$/, '');
      const name = (row.problem_name || '').trim();
      const numOccur = parseInt(row.num_occur || '1', 10) || 1;

      if (!link || !name) continue;

      const slug = slugFromLink(link);
      const meta = problemsMeta[link] ?? { difficulty: '', solution: '' };

      if (!problemMap.has(slug)) {
        problemMap.set(slug, {
          slug,
          name,
          link: link + '/',
          difficulty: meta.difficulty,
          solution: meta.solution,
          companies: [],
          occurrences: {},
          totalOccurrences: 0,
        });
      }

      const entry = problemMap.get(slug)!;
      if (!entry.companies.includes(company)) entry.companies.push(company);
      entry.occurrences[company] = numOccur;
      entry.totalOccurrences += numOccur;
    }
  }

  console.log(`  Total unique problems: ${problemMap.size}`);

  // Step 3: Upsert all problems into MongoDB
  console.log('Seeding into MongoDB...');
  const docs = [...problemMap.values()];
  const BATCH = 100;
  let processed = 0;

  for (let i = 0; i < docs.length; i += BATCH) {
    const batch = docs.slice(i, i + BATCH);
    const ops = batch.map(doc => ({
      updateOne: {
        filter: { slug: doc.slug },
        update: { $set: doc },
        upsert: true,
      },
    }));
    await collection.bulkWrite(ops);
    processed += batch.length;
    process.stdout.write(`\r  Progress: ${processed}/${docs.length}`);
  }

  console.log(`\n  Done! Seeded ${processed} LeetCode problems`);

  // Create indexes
  await collection.createIndex({ name: 'text', companies: 'text' });
  await collection.createIndex({ difficulty: 1 });
  await collection.createIndex({ companies: 1 });
  await collection.createIndex({ totalOccurrences: -1 });
  await collection.createIndex({ slug: 1 }, { unique: true });
  console.log('  Indexes created');

  await mongoose.disconnect();
  console.log('Done!');
}

seedLeetcode().catch(err => {
  console.error(err);
  process.exit(1);
});
