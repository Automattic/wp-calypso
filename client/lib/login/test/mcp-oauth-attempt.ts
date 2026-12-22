import { vi } from 'vitest';
import {
	getChatGPTFragmentAttempt,
	getMcpOAuthAttempt,
	getMcpOAuthProperties,
} from '../mcp-oauth-attempt';

const now = 1800000000;
const id = 'a'.repeat( 32 );
const signature = 'f'.repeat( 64 );
const target = 'https://public-api.wordpress.com/oauth2-1/authorize/';
const fields = new URLSearchParams( {
	oauth2_1_funnel_attempt: id,
	oauth2_1_funnel_integration: 'chatgpt',
	oauth2_1_funnel_expires: String( now + 900 ),
} ).toString();
const query = fields + '&oauth2_1_funnel_signature=' + signature;

beforeEach( () => {
	vi.spyOn( Date, 'now' ).mockReturnValue( now * 1000 );
} );

afterEach( () => vi.restoreAllMocks() );

describe( 'MCP OAuth attribution', () => {
	it.each( [ 'authorize', 'authorize/', 'authenticate', 'authenticate/' ] )(
		'projects just the join fields from %s',
		( route ) => {
			const destination = target.replace( 'authorize/', route ) + '?' + query;
			const attempt = getMcpOAuthAttempt( destination + '&state=ignored&idp_hint=claude' );
			expect( getMcpOAuthProperties( attempt ) ).toEqual( {
				attempt_id: id,
				integration: 'chatgpt',
			} );
			expect( getMcpOAuthAttempt( destination.replace( 'chatgpt', 'claude' ) )?.integration ).toBe(
				'claude'
			);
		}
	);

	it( 'does not extend the server window on reuse', () => {
		const destination = target + '?' + query;
		const attempt = getMcpOAuthAttempt( destination );
		vi.mocked( Date.now ).mockReturnValue( ( now + 900 ) * 1000 - 1 );
		expect( getMcpOAuthProperties( attempt ) ).not.toBeNull();
		vi.mocked( Date.now ).mockReturnValue( ( now + 900 ) * 1000 );
		expect( getMcpOAuthProperties( attempt ) ).toBeNull();
		expect( getMcpOAuthAttempt( destination ) ).toBeNull();
		expect( getChatGPTFragmentAttempt( '#' + fields ) ).toBeNull();
	} );

	it( 'accepts a slow clock without adding time to the local window', () => {
		vi.mocked( Date.now ).mockReturnValue( ( now - 60 ) * 1000 );
		const attempt = getMcpOAuthAttempt( target + '?' + query );
		expect( attempt?.expires ).toBe( now + 840 );
		expect( getChatGPTFragmentAttempt( '#' + fields ) ).toEqual( attempt );
		vi.mocked( Date.now ).mockReturnValue( ( now + 840 ) * 1000 );
		expect( getMcpOAuthProperties( attempt ) ).toBeNull();
	} );

	it( 'rejects malformed, expired, mixed and ambiguous destinations', () => {
		const valid = target + '?' + query;
		const invalid = [
			undefined,
			null,
			[ valid ],
			valid.replace( 'https:', 'http:' ),
			valid.replace( '.com/', '.com.example/' ),
			valid.replace( 'https://', 'https://user@' ),
			valid.replace( '/authorize/', '/other/../authorize/' ),
			valid.replace( 'oauth2-1', 'oauth2' ),
			valid + '#ignored',
			valid + '&chatgpt_resume=fixture',
			valid.replace( signature, 'short' ),
			target + '?' + fields,
			valid.replace( id, id.toUpperCase() ),
			valid.replace( id, id.slice( 1 ) ),
			valid.replace( 'chatgpt', 'claude_code' ),
			valid.replace( 'chatgpt', 'other' ),
			valid.replace( String( now + 900 ), String( now ) ),
			valid.replace( String( now + 900 ), String( now + 1201 ) ),
			valid.replace( String( now + 900 ), String( now + 1500 ) ),
			valid.replace( String( now + 900 ), '1.8e9' ),
			valid + '&oauth2_1_funnel_attempt=' + id,
			valid + '&oauth2%5F1_funnel_integration=claude',
			valid + '&oauth2.1.funnel.expires=1',
			valid + '&oauth2+1_funnel_signature=another',
			valid + '&oauth2_1_funnel_attempt%5B%5D=fixture',
			valid + '&oauth2_1_funnel_integration%00=claude',
		];
		for ( const destination of invalid ) {
			expect( getMcpOAuthAttempt( destination ) ).toBeNull();
		}
	} );

	it( 'accepts only the exact ChatGPT fragment', () => {
		const hash = '#' + fields;
		expect( getChatGPTFragmentAttempt( hash ) ).toEqual( {
			attempt_id: id,
			integration: 'chatgpt',
			expires: now + 900,
		} );
		for ( const invalid of [
			'#' + query,
			'#' + fields.split( '&' ).reverse().join( '&' ),
			hash.replace( 'chatgpt', 'claude' ),
			hash.replace( id, 'invalid' ),
			hash + '&extra=1',
			hash + '&oauth2_1_funnel_integration=chatgpt',
			hash.replace( 'attempt', 'attempt[]' ),
		] ) {
			expect( getChatGPTFragmentAttempt( invalid ) ).toBeNull();
		}
	} );
} );
