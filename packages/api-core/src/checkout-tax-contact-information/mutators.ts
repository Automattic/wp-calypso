import { wpcom } from '../wpcom-fetcher';
import type { TaxValidationResponse, ValidateTaxContactInfoParams } from './types';

export async function validateTaxContactInformation(
	params: ValidateTaxContactInfoParams
): Promise< TaxValidationResponse > {
	return await wpcom.req.post( {
		path: '/me/tax-contact-information/validate',
		body: params,
	} );
}
