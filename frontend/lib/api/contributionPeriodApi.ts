export interface GeneratePeriodsPayload {
  year: number;
}

export interface GenerationError {
  memberId: string;
  memberName: string;
  message: string;
}

export interface GeneratePeriodsResponse {
  success: boolean;
  message: string;
  year: number;
  totalMembers: number;
  generatedCount: number;
  skippedCount: number;
  errorCount: number;
  errors: GenerationError[];
}