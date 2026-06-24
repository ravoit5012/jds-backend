import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type JdDocument = Jd & Document;

@Schema()
class Organisation {
  @Prop() name: string;
  @Prop() established: string;
  @Prop() employees: number;
  @Prop() website: string;
  @Prop() linkedIn: string;
  @Prop() orgType: string;
  @Prop() businessNature: string;
}

@Schema()
class JobProfile {
  @Prop() title: string;
  @Prop() description: string;
  @Prop() roleDetails: string;
  @Prop() minHires: number;
  @Prop() expectedHires: number;
  @Prop({ type: [String] }) locations: string[];
  @Prop() skills: string;
  @Prop() minCgpa: number;
  @Prop() backlogEligible: boolean;
}

@Schema()
class SelectionProcess {
  @Prop() resumeShortlist: boolean;
  @Prop() mode: string;
  @Prop() hasTest: boolean;
  @Prop() testMode: string;
  @Prop() testDuration: number;
  @Prop() aptitude: boolean;
  @Prop() technical: boolean;
  @Prop() groupDiscussion: boolean;
  @Prop() personalInterview: boolean;
  @Prop() technicalRound: boolean;
  @Prop() hrRound: boolean;
  @Prop() otherProcesses: string;
  @Prop() rounds: number;
  @Prop() medicalTest: boolean;
}

@Schema()
class Eligibility {
  @Prop() diversityRecruiting: boolean;
  @Prop() recruitingPhDs: boolean;
  @Prop({ type: [String] }) departments: string[];
}

@Schema()
class SalaryDetails {
  @Prop() ctcRaw: string;
  @Prop() ctcValue: number;
  @Prop() baseRaw: string;
  @Prop() grossRaw: string;
  @Prop() ctcBreakup: string;
  @Prop() joiningBonus: number;
  @Prop() relocationBonus: number;
  @Prop() medicalAllowance: number;
  @Prop() retentionBonus: number;
  @Prop() perks: string;
}

@Schema({ timestamps: true })
export class Jd {
  @Prop({ type: Object }) organisation: Organisation;
  @Prop({ type: Object }) jobProfile: JobProfile;
  @Prop({ type: Object }) selectionProcess: SelectionProcess;
  @Prop({ type: Object }) eligibility: Eligibility;
  @Prop({ type: Object }) salaryDetails: SalaryDetails;
  @Prop({ unique: true }) fileName: string;
  @Prop({ default: 0 }) viewCount: number;
  @Prop({ default: 2025 }) year: number;
  @Prop({ default: 'markdown' }) source: string;
  @Prop({ default: null }) profileCode: string;
}

export const JdSchema = SchemaFactory.createForClass(Jd);

JdSchema.index({
  'organisation.name': 'text',
  'jobProfile.title': 'text',
  'jobProfile.description': 'text',
  'jobProfile.skills': 'text',
  'eligibility.departments': 'text',
});
