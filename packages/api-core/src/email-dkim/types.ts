export interface TitanDkimRecord {
	name: string;
	type: 'TXT';
	data: string;
}

export type TitanDkimStatusValue = 'found' | 'missing' | 'not_applicable' | 'unknown';

export interface TitanDkimStatus {
	domain: string;
	status: TitanDkimStatusValue;
	checked_at: string | null;
	record: TitanDkimRecord | null;
}
