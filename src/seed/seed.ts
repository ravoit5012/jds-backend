import * as fs from 'fs';
import * as path from 'path';
import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const JD_FILES_DIR = path.resolve(__dirname, '../../../JD_files_md/files_md');

function parseBoolean(val: string): boolean {
  return /yes|true/i.test(val ?? '');
}

function parseNumber(val: string): number {
  const cleaned = (val ?? '').replace(/[^0-9.]/g, '');
  return cleaned ? parseFloat(cleaned) : 0;
}

function extractTable(content: string, heading: string): Record<string, string> {
  const result: Record<string, string> = {};
  const sectionRegex = new RegExp(`## ${heading}[\\s\\S]*?(?=## |$)`, 'i');
  const section = content.match(sectionRegex)?.[0] ?? '';

  const rows = section.matchAll(/\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|/g);
  for (const row of rows) {
    const key = row[1].trim().replace(/:$/, ''); // normalize trailing-colon variants
    const val = row[2].trim().replace(/<br>/gi, '\n').replace(/\[.*?\]\((.*?)\)/g, '$1');
    if (key && key !== 'Field' && key !== ':-') result[key] = val;
  }
  return result;
}

function parseJdFile(filePath: string, fileName: string): Record<string, any> {
  const content = fs.readFileSync(filePath, 'utf-8');

  const org = extractTable(content, 'About Organisation');
  const job = extractTable(content, 'Job Profile');
  const sel = extractTable(content, 'Selection Process');
  const elig = extractTable(content, 'Eligible Academic Programs');
  const sal = extractTable(content, 'Salary Details');

  const ctcRaw = sal['Cost to Company (CTC)*'] ?? sal['Cost to Company'] ?? '';
  const ctcValue = parseNumber(ctcRaw) * (ctcRaw.toLowerCase().includes('lakh') || ctcRaw.match(/\bL\b/i) ? 100000 : 1);

  const locations = (job['Location(s)/Place of Posting'] ?? job['Location'] ?? '')
    .split(/[,;\/]/)
    .map((l: string) => l.trim())
    .filter(Boolean);

  const departments = (elig['Eligible Departments'] ?? '')
    .split(/[,;]/)
    .map((d: string) => d.trim())
    .filter(Boolean);

  return {
    fileName,
    year: 2025,
    source: 'markdown',
    profileCode: null,
    organisation: {
      name: org['Name of Company'] ?? '',
      established: org['Date of Establishment'] ?? '',
      employees: parseNumber(org['Number of Employees']),
      website: org['Website'] ?? '',
      linkedIn: org['Social Media Page Link'] ?? '',
      orgType: org['Type of Organization'] ?? '',
      businessNature: org['Nature of Business'] ?? '',
    },
    jobProfile: {
      title: job['Job Title'] ?? '',
      description: job['Job Description'] ?? '',
      roleDetails: job['Role Details'] ?? '',
      minHires: parseNumber(job['Minimum No. of Hires']),
      expectedHires: parseNumber(job['Expected No. of Hires']),
      locations,
      skills: job['Skillset'] ?? '',
      minCgpa: parseNumber(job['Minimum CGPA']),
      backlogEligible: parseBoolean(job['Students with backlog eligible']),
    },
    selectionProcess: {
      resumeShortlist: parseBoolean(sel['Resume Shortlist']),
      mode: sel['Mode of Selection'] ?? '',
      hasTest: parseBoolean(sel['Test']),
      testMode: sel['Mode of Test'] ?? '',
      testDuration: parseNumber(sel['Test duration (minutes)']),
      aptitude: parseBoolean(sel['Aptitude/Psycometric']),
      technical: parseBoolean(sel['Technical']),
      groupDiscussion: parseBoolean(sel['Group Discussion']),
      personalInterview: parseBoolean(sel['Personal Interview']),
      technicalRound: parseBoolean(sel['Technical Round']),
      hrRound: parseBoolean(sel['HR Round']),
      otherProcesses: sel['Other Processes (if any)'] ?? '',
      rounds: parseNumber(sel['No. of Rounds']),
      medicalTest: parseBoolean(sel['Medical Test']),
    },
    eligibility: {
      diversityRecruiting: parseBoolean(elig['Diversity Recruiting']),
      recruitingPhDs: parseBoolean(elig['Recruiting PHDs']),
      departments,
    },
    salaryDetails: {
      ctcRaw,
      ctcValue,
      baseRaw: sal['Base or Fixed Take Home Salary'] ?? '',
      grossRaw: sal['Gross Salary'] ?? '',
      ctcBreakup: sal['CTC Breakup'] ?? '',
      joiningBonus: parseNumber(sal['Joining Bonus']),
      relocationBonus: parseNumber(sal['Relocation Bonus']),
      medicalAllowance: parseNumber(sal['Medical Allowance']),
      retentionBonus: parseNumber(sal['Retention Bonus']),
      perks: sal['Any other perks/ benefits/ components'] ?? '',
    },
  };
}

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not set');
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 60000,
    connectTimeoutMS: 60000,
  });
  console.log('Connected!');

  const db = conn.connection.db;
  if (!db) throw new Error('DB connection not established');
  const collection = db.collection('jds');

  const files = fs.readdirSync(JD_FILES_DIR).filter(f => f.endsWith('.md'));
  console.log(`Found ${files.length} JD files`);

  const BATCH = 50;
  let processed = 0;
  let errors = 0;

  for (let i = 0; i < files.length; i += BATCH) {
    const batch = files.slice(i, i + BATCH);
    const docs: Record<string, any>[] = [];

    for (const file of batch) {
      try {
        const doc = parseJdFile(path.join(JD_FILES_DIR, file), file);
        docs.push(doc);
      } catch (e) {
        errors++;
        console.error(`Error parsing ${file}:`, e);
      }
    }

    if (docs.length) {
      const ops = docs.map(doc => ({
        updateOne: {
          filter: { fileName: doc.fileName },
          update: { $set: doc },
          upsert: true,
        },
      }));
      await collection.bulkWrite(ops);
      processed += docs.length;
      console.log(`Progress: ${processed}/${files.length} (${errors} errors)`);
    }
  }

  // Create text index
  try {
    await collection.createIndex({
      'organisation.name': 'text',
      'jobProfile.title': 'text',
      'jobProfile.skills': 'text',
      'eligibility.departments': 'text',
    });
    console.log('Text index created');
  } catch (e) {
    console.log('Text index already exists or creation failed');
  }

  console.log(`\nSeeding complete! ${processed} JDs imported, ${errors} errors.`);
  await mongoose.disconnect();
}

seed().catch(err => {
  console.error(err);
  process.exit(1);
});
