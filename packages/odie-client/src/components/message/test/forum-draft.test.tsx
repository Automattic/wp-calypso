import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { useOdieAssistantContext } from '../../../context';
import { ForumDraft } from '../forum-draft';

vi.mock( 'wpcom-proxy-request', () => ( {
	default: vi.fn(),
	canAccessWpcomApis: () => true,
} ) );
vi.mock( '../../../context', () => ( { useOdieAssistantContext: vi.fn() } ) );

const trackEvent = vi.fn();

const renderDraft = ( { isMock = false } = {} ) =>
	render(
		<QueryClientProvider client={ new QueryClient() }>
			<ForumDraft
				draft={ { title: 'Homepage', content: 'How do I get it back?' } }
				isMock={ isMock }
			/>
		</QueryClientProvider>
	);

const post = () =>
	userEvent.click( screen.getByRole( 'button', { name: 'Post to public forum' } ) );

beforeEach( () => {
	vi.clearAllMocks();
	( useOdieAssistantContext as Mock ).mockReturnValue( {
		selectedSiteId: 123,
		selectedSiteURL: 'https://mysite.wordpress.com',
		trackEvent,
	} );
	( wpcomRequest as Mock ).mockResolvedValue( {
		success: true,
		topic_ID: 1,
		topic_URL: 'https://wordpress.com/forums/topic/homepage/',
	} );
} );

describe( 'ForumDraft', () => {
	it( 'posts the edited question without the site, and links to it', async () => {
		renderDraft();
		await userEvent.type( screen.getByLabelText( 'Question' ), ' Thanks!' );
		await post();

		expect( await screen.findByRole( 'link', { name: /View your post/ } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/forums/topic/homepage/'
		);
		const { path, body } = ( wpcomRequest as Mock ).mock.calls[ 0 ][ 0 ];
		expect( path ).toBe( '/help/forum/new' );
		expect( body ).toMatchObject( {
			subject: 'Homepage',
			message: 'How do I get it back? Thanks!',
			hide_blog_info: true,
		} );
		expect( body ).not.toHaveProperty( 'blog_url' );
		expect( body ).not.toHaveProperty( 'blog_id' );
	} );

	it( 'sends the site only when the user includes it', async () => {
		renderDraft();
		await userEvent.click( screen.getByLabelText( 'Include my site address' ) );
		await post();

		expect( ( wpcomRequest as Mock ).mock.calls[ 0 ][ 0 ].body ).toMatchObject( {
			hide_blog_info: false,
			blog_id: 123,
			blog_url: 'https://mysite.wordpress.com',
		} );
	} );

	it( 'points out an email address and removes it', async () => {
		renderDraft();
		await userEvent.type( screen.getByLabelText( 'Question' ), ' Write to jane@example.com' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Remove jane@example.com' } ) );

		expect( screen.getByLabelText( 'Question' ) ).toHaveValue(
			'How do I get it back? Write to [removed]'
		);
		expect( screen.queryByRole( 'button', { name: /^Remove/ } ) ).toBeNull();
	} );

	it( 'keeps the edits when posting fails', async () => {
		( wpcomRequest as Mock ).mockRejectedValue( new Error( 'Nope' ) );
		renderDraft();
		await userEvent.type( screen.getByLabelText( 'Title' ), ' broke' );
		await post();

		expect( await screen.findByRole( 'alert' ) ).toBeVisible();
		expect( screen.getByLabelText( 'Title' ) ).toHaveValue( 'Homepage broke' );
	} );

	it( 'keeps the edits when the user goes on chatting', async () => {
		renderDraft();
		await userEvent.type( screen.getByLabelText( 'Title' ), ' broke' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Keep chatting' } ) );
		expect( screen.queryByLabelText( 'Title' ) ).toBeNull();
		await userEvent.click( screen.getByRole( 'button', { name: 'Review draft' } ) );

		expect( screen.getByLabelText( 'Title' ) ).toHaveValue( 'Homepage broke' );
	} );

	it( 'never sends or records anything for the mock', async () => {
		renderDraft( { isMock: true } );
		await post();

		expect(
			await screen.findByRole( 'link', { name: /View your post/ }, { timeout: 3000 } )
		).toBeVisible();
		expect( wpcomRequest ).not.toHaveBeenCalled();
		expect( trackEvent ).not.toHaveBeenCalled();
	} );
} );
