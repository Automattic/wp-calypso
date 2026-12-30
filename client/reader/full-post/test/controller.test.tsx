/** @vitest-environment jsdom */
import config from '@automattic/calypso-config';
import { blogPost } from '../controller';

vi.mock( '@automattic/calypso-config', () => ( { default: { isEnabled: vi.fn() } } ) );
vi.mock( 'calypso/reader/controller-helper', () => ( { trackPageLoad: vi.fn() } ) );

const code = 'june.123.456.x7KpQ2mN8vRt4LwZ9aBcDe';
const context = () => ( {
	params: { blog: '7', post: '8' },
	query: { share_code: code },
	primary: undefined as unknown,
} );

afterEach( () => {
	vi.clearAllMocks();
} );

it( 'removes only attribution while retaining the post, other query values, fragment and history state', () => {
	vi.mocked( config.isEnabled ).mockReturnValue( true );
	window.history.replaceState(
		{ test: true },
		'',
		`/reader/blogs/7/posts/8?x=one&share_code=${ code }#comments`
	);
	const next = vi.fn();
	const ctx = context();
	blogPost( ctx, next );
	expect( ctx.primary ).toHaveProperty( 'props.shareInviteCode', code );
	expect( window.location.pathname ).toBe( '/reader/blogs/7/posts/8' );
	expect( window.location.search ).toBe( '?x=one' );
	expect( window.location.hash ).toBe( '#comments' );
	expect( window.history.state ).toEqual( { test: true } );
	expect( next ).toHaveBeenCalledOnce();
} );

it( 'leaves the URL unchanged when the feature is off', () => {
	vi.mocked( config.isEnabled ).mockReturnValue( false );
	const path = `/reader/blogs/7/posts/8?share_code=${ code }#comments`;
	window.history.replaceState( null, '', path );
	blogPost( context(), vi.fn() );
	expect( window.location.pathname + window.location.search + window.location.hash ).toBe( path );
} );
