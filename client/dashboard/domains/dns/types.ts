import type { DnsRecord, DnsRecordType } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

export type DnsRecordTypeFormData = {
	type: DnsRecordType;
};

export type DnsRecordFormData = {
	type: DnsRecordType;
	domain: string;
	name: string;
	data: string;
	ttl: number;
	flags: number; // CAA
	tag: string; // CAA
	value: string; // CAA
	aux: number; // MX, SRV
	service: string; // SRV
	protocol: string; // SRV
	weight: number; // SRV
	target: string; // SRV
	port: number; // SRV
};

export type DnsRecordConfig = {
	description?: string;
	fields: Field< DnsRecordFormData >[];
	form: {
		layout: { type: 'regular' };
		fields: string[];
	};
	// Function to transform the form data into the format expected by the DNS endpoint
	transformData: ( data: DnsRecordFormData, domainName: string, type: DnsRecordType ) => DnsRecord;
};
