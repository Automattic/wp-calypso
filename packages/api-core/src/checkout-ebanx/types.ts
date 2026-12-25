/**
 * Everything needed to load and configure the EBANX SDK for one request.
 */
export interface EbanxConfiguration {
	js_url: string;
	environment: string;
	public_key: string;
}
