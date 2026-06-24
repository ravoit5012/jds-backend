import * as fs from 'fs';
import * as path from 'path';
import * as mongoose from 'mongoose';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const ROOT = path.resolve(__dirname, '../../../');

const DEPT_CODES: Record<string, string> = {
  AM1: 'Applied Mechanics',
  BB1: 'Biochemical Engineering & Biotechnology', BB5: 'Biochemical Engineering & Biotechnology (MTech)',
  CE1: 'Civil Engineering', CEA: 'Civil Engineering (Adv)', CEB: 'Civil Engineering (Env)', CEE: 'Civil Engineering (Env Engg)', CEF: 'Civil Engineering (Geotech)',
  CH1: 'Chemical Engineering', CH7: 'Chemical Engineering (MTech)',
  CS1: 'Computer Science & Engineering', CS5: 'Computer Science & Engineering (MTech)',
  CSA: 'Computer Science (Dual)', CSB: 'Computer Science (AI)', CSC: 'Computer Science (DS)',
  CSE: 'Computer Science (Spec)', CSF: 'Computer Science (Spec)', CSG: 'Computer Science (Spec)',
  CSH: 'Computer Science (Spec)', CSJ: 'Computer Science (Spec)', CSK: 'Computer Science (Spec)',
  EE1: 'Electrical Engineering', EE3: 'Electrical Engineering (MTech)',
  EEB: 'Electrical Engineering (Power)', EEC: 'Electrical Engineering (Control)',
  EEH: 'Electrical Engineering (VLSI)', EER: 'Electrical Engineering (RF)',
  ES1: 'Environmental Studies',
  MCS: 'Master of Computer Science',
  ME1: 'Mechanical Engineering', ME2: 'Mechanical Engineering (MTech)',
  MEA: 'Mechanical Engineering (Design)', MEB: 'Mechanical Engineering (Thermal)',
  MEC: 'Mechanical Engineering (Prod)', MED: 'Mechanical Engineering (Spec)',
  MS1: 'Management Studies (MBA)',
  MT1: 'Materials Science & Engineering', MT6: 'Materials Science & Engineering (MTech)',
  PH1: 'Physics', PH5: 'Physics (MTech)',
  SMF: 'Management Studies (Finance)', SMG: 'Management Studies (General)',
  SMN: 'Management Studies (Entrepreneurship)', SMT: 'Management Studies (Technology)',
  TT1: 'Textile Technology',
};

function parseDepts(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  let s = Array.isArray(raw) ? raw.join(',') : String(raw);
  // Strip [arr[[...]]] wrapper used in the portal data
  s = s.replace(/\[arr\[\[/, '').replace(/\]\]\]/, '');
  const parts = s.split(',').map(p => p.trim()).filter(p => /^[A-Z]{2,4}$/.test(p) || /^[A-Z]{2,3}[0-9]/.test(p));
  return [...new Set(parts.map(c => DEPT_CODES[c] ?? c).filter(Boolean))];
}

function parseLocations(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw.split(/[,;\/]/).map(l => l.trim()).filter(Boolean);
}

function safeNum(v: any): number {
  if (v === null || v === undefined) return 0;
  const n = parseFloat(String(v).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? 0 : n;
}

function safeBool(v: any): boolean {
  if (typeof v === 'boolean') return v;
  if (v === 'true' || v === '1' || v === 1) return true;
  if (v === 'false' || v === '0' || v === 0) return false;
  return /^(true|yes|1)$/i.test(String(v ?? ''));
}

function fmtLpa(val: number): string {
  if (!val || val <= 0) return '';
  const lpa = val / 100000;
  return `₹${lpa.toFixed(2)} L Per Annum`;
}

const TYPE_TO_ORG: Record<string, string> = {
  tech: 'Tech', it: 'IT', analytics: 'Analytics', consult: 'Consulting',
  management: 'Management', finance: 'Finance', research: 'Research',
  software: 'Tech', engineering: 'Core Engineering',
};

const NATURE_TO_ORG: Record<string, string> = {
  it_software: 'Tech', data_science: 'Data Science', consulting: 'Consulting',
  finance: 'Finance', core_sector: 'Core Engineering', management: 'Management',
  education_research: 'Research',
};

function mapItem(item: any, year: number): Record<string, any> {
  const jp = (typeof item.jobProfile === 'object' && item.jobProfile) ? item.jobProfile : {};
  const sp = (typeof item.selection_process === 'object' && item.selection_process) ? item.selection_process : {};
  const sd = (typeof item.salary_details === 'object' && item.salary_details) ? item.salary_details : {};

  const title = jp.job_title || item.designation || '';
  // description can be object {project_details: "..."} for 2026
  const rawDesc = item.description;
  const descStr = rawDesc && typeof rawDesc === 'object' ? (rawDesc.project_details ?? '') : String(rawDesc ?? '');
  const description = jp.job_descrp || descStr || '';

  const minCgpa = safeNum(jp.min_cgpa ?? sp.min_cgpa ?? 0);
  const minHires = safeNum(jp.min_hires ?? sp.offers ?? 0);
  const expectedHires = safeNum(jp.expected_hires ?? 0);
  const backlogEligible = safeBool(jp.backlog ?? false);
  const skills = jp.skillset || '';

  // orgType: 2022-2024 use item.type, 2026 uses jp.natureOfJobProfile
  const orgType = NATURE_TO_ORG[jp.natureOfJobProfile ?? '']
    ?? TYPE_TO_ORG[String(item.type ?? '').toLowerCase()]
    ?? '';

  // Salary — at top level for all years
  const ctcValue = safeNum(item.ctc ?? sd.ctc ?? 0);
  const grossValue = safeNum(item.gross ?? sd.gross ?? 0);
  const baseValue = safeNum(item.base ?? sd.base ?? 0);
  const joiningBonus = safeNum(sd.joining_bonus ?? item.joining_bonus ?? 0);
  const retentionBonus = safeNum(sd.retention_bonus ?? 0);
  const relocationBonus = safeNum(sd.relocation_bonus ?? 0);
  const medicalAllowance = safeNum(sd.medical_allowance_min ?? sd.ctc_medical_min ?? item.medical_allowance_max ?? 0);
  const ctcBreakup = (sd.ctc_breakup && sd.ctc_breakup !== 'No') ? sd.ctc_breakup : '';
  const perks = sd.perks || sd.facilities || '';

  // Selection process — 2022-2024 have flat keys; 2026 has richer structure
  const hasOnlineTest = safeBool(sp.online_test ?? sp.written_test ?? false);
  const hasOfflineTest = safeBool(sp.offline_test ?? false);
  const hasTest = hasOnlineTest || hasOfflineTest;
  const mode = sp.hiring_method || '';
  const otherProcesses = typeof sp.others === 'string' && sp.others
    ? sp.others
    : (typeof sp.process === 'string' ? sp.process : '');

  return {
    fileName: `json_${item.session_code ?? year}_${item.profile_code}`,
    year,
    source: 'json',
    profileCode: String(item.profile_code ?? ''),
    organisation: {
      name: item.company_name ?? '',
      established: '',
      employees: 0,
      website: '',
      linkedIn: '',
      orgType,
      businessNature: '',
    },
    jobProfile: {
      title,
      description,
      roleDetails: '',
      minHires,
      expectedHires,
      locations: parseLocations(item.location),
      skills,
      minCgpa,
      backlogEligible,
    },
    selectionProcess: {
      resumeShortlist: safeBool(sp.resume ?? sp.resume_before ?? false),
      mode,
      hasTest,
      testMode: hasOnlineTest ? 'Online' : (hasOfflineTest ? 'Offline' : ''),
      testDuration: safeNum(sp.onlineWritten?.duration ?? sp.offlineWritten?.duration ?? 0),
      aptitude: safeBool(sp.psycho_test ?? sp.onlineWritten?.psycho ?? sp.offlineWritten?.apt ?? false),
      technical: safeBool(sp.tech_round ?? sp.onlineWritten?.tech ?? sp.offlineWritten?.tech ?? false),
      groupDiscussion: safeBool(sp.group_discussion ?? false),
      personalInterview: safeBool(sp.interview ?? false),
      technicalRound: safeBool(sp.tech_round ?? false),
      hrRound: safeBool(sp.hr_round ?? false),
      otherProcesses,
      rounds: safeNum(sp.rounds ?? 0),
      medicalTest: safeBool(sp.medical_test ?? false),
    },
    eligibility: {
      diversityRecruiting: false,
      recruitingPhDs: false,
      departments: parseDepts(item.eligible_depts),
    },
    salaryDetails: {
      ctcValue,
      ctcRaw: fmtLpa(ctcValue),
      baseValue,
      baseRaw: fmtLpa(baseValue),
      grossValue,
      grossRaw: fmtLpa(grossValue),
      ctcBreakup,
      joiningBonus,
      relocationBonus,
      medicalAllowance,
      retentionBonus,
      perks,
    },
    viewCount: 0,
  };
}

async function seedJson() {
  const uri = process.env.MONGODB_URI;
  if (!uri) { console.error('MONGODB_URI not set'); process.exit(1); }

  console.log('Connecting to MongoDB...');
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 60000,
    connectTimeoutMS: 60000,
  });
  const db = conn.connection.db!;
  const collection = db.collection('jds');

  // 2025 is seeded from richer markdown files; we seed 2022/2023/2024/2026 from JSON
  const YEARS_TO_SEED = [2022, 2023, 2024, 2026];

  for (const yr of YEARS_TO_SEED) {
    const filePath = path.join(ROOT, `placement${yr}.json`);
    if (!fs.existsSync(filePath)) {
      console.log(`Skipping ${yr} — file not found`);
      continue;
    }

    const raw = fs.readFileSync(filePath, { encoding: 'utf8' });
    const items: any[] = JSON.parse(raw);
    console.log(`\nSeeding ${yr}: ${items.length} items`);

    const BATCH = 100;
    let processed = 0;

    for (let i = 0; i < items.length; i += BATCH) {
      const batch = items.slice(i, i + BATCH);
      const docs = batch.map(item => mapItem(item, yr));

      const ops = docs.map(doc => ({
        updateOne: {
          filter: { fileName: doc.fileName },
          update: { $set: doc },
          upsert: true,
        },
      }));

      await collection.bulkWrite(ops);
      processed += docs.length;
      process.stdout.write(`\r  Progress: ${processed}/${items.length}`);
    }
    console.log(`\n  Done ${yr}: ${processed} JDs`);
  }

  console.log('\nJSON seeding complete!');
  await mongoose.disconnect();
}

seedJson().catch(err => {
  console.error(err);
  process.exit(1);
});
