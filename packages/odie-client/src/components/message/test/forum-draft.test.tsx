import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { useOdieAssistantContext } from '../../../context';
import { isForumTestEnvironment } from '../../../utils/is-forum-test-environment';
import { ForumDraft } from '../forum-draft';

vi.mock( 'wpcom-proxy-request', () => ( {
	default: vi.fn(),
	canAccessWpcomApis: () => true,
} ) );
vi.mock( '../../../utils/is-forum-test-environment', () => ( {
	isForumTestEnvironment: vi.fn( () => false ),
} ) );
vi.mock( '../../../context', () => ( { useOdieAssistantContext: vi.fn() } ) );

const trackEvent = vi.fn();

const renderDraft = ( {
	isMock = false,
	messageId,
	locale,
}: { isMock?: boolean; messageId?: number; locale?: string } = {} ) =>
	render(
		<QueryClientProvider client={ new QueryClient() }>
			<ForumDraft
				draft={ { title: 'Homepage', content: 'How do I get it back?', locale } }
				isMock={ isMock }
				messageId={ messageId }
			/>
		</QueryClientProvider>
	);

const post = () =>
	userEvent.click( screen.getByRole( 'button', { name: 'Post to public forum' } ) );

beforeEach( () => {
	vi.clearAllMocks();
	window.localStorage.clear();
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
	it( 'posts the edited question with the site hidden, and links to it', async () => {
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
			locale: 'en',
			hide_blog_info: true,
			blog_id: 123,
			blog_url: 'https://mysite.wordpress.com',
			is_ai_drafted: true,
			should_use_test_forums: false,
		} );
	} );

	it( 'sends an empty site address when no site is selected', async () => {
		( useOdieAssistantContext as Mock ).mockReturnValue( { trackEvent } );
		renderDraft();
		expect( screen.queryByLabelText( 'Include my site address' ) ).toBeNull();
		await post();

		const { body } = ( wpcomRequest as Mock ).mock.calls[ 0 ][ 0 ];
		expect( body ).toMatchObject( { hide_blog_info: true, blog_url: '' } );
		expect( body.blog_id ).toBeUndefined();
	} );

	it( "posts to the forum in the draft's language", async () => {
		renderDraft( { locale: 'es' } );
		await post();

		expect( ( wpcomRequest as Mock ).mock.calls[ 0 ][ 0 ].body.locale ).toBe( 'es' );
	} );

	it( 'posts to the test forums in test environments', async () => {
		( isForumTestEnvironment as Mock ).mockReturnValueOnce( true );
		renderDraft();
		await post();

		expect( ( wpcomRequest as Mock ).mock.calls[ 0 ][ 0 ].body.should_use_test_forums ).toBe(
			true
		);
	} );

	it( 'says when the question is waiting for approval, also after a reload', async () => {
		( wpcomRequest as Mock ).mockResolvedValue( {
			success: true,
			topic_ID: 1,
			topic_URL: 'https://wordpress.com/forums/topic/homepage/',
			is_pending: true,
		} );
		renderDraft( { messageId: 5 } );
		await post();

		expect( await screen.findByText( 'Your question is waiting for approval' ) ).toBeVisible();
		expect( screen.queryByText( 'Your question is on the forum' ) ).toBeNull();
		expect( screen.queryByRole( 'link', { name: /View your post/ } ) ).toBeNull();

		vi.resetModules();
		const { useForumDraftState } = await import( '../../../hooks/use-forum-draft-state' );
		const { result } = renderHook( () =>
			useForumDraftState( { title: 'Homepage', content: 'How do I get it back?' }, 5 )
		);
		expect( result.current[ 0 ] ).toMatchObject( { status: 'posted', isAwaitingApproval: true } );
	} );

	it( 'shows the site in the post only when the user includes it', async () => {
		renderDraft();
		expect( screen.getByText( /moderators and staff can still see/ ) ).toBeVisible();
		await userEvent.click( screen.getByLabelText( 'Include my site address' ) );
		expect( screen.getByText( /Only logged-in users will see mysite/ ) ).toBeVisible();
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

	it( 'posts the site that was selected when the box was ticked', async () => {
		renderDraft( { messageId: 1 } ).unmount();
		const { unmount } = renderDraft( { messageId: 1 } );
		await userEvent.click( screen.getByLabelText( 'Include my site address' ) );
		unmount();
		( useOdieAssistantContext as Mock ).mockReturnValue( {
			selectedSiteId: 456,
			selectedSiteURL: 'https://other.wordpress.com',
			trackEvent,
		} );
		renderDraft( { messageId: 1 } );
		expect( screen.getByText( /mysite\.wordpress\.com/ ) ).toBeVisible();
		await post();

		expect( ( wpcomRequest as Mock ).mock.calls[ 0 ][ 0 ].body.blog_id ).toBe( 123 );
	} );

	it( "doesn't post when the user presses Enter in the title", async () => {
		renderDraft();
		await userEvent.type( screen.getByLabelText( 'Title' ), '{Enter}' );

		expect( wpcomRequest ).not.toHaveBeenCalled();
	} );

	it( 'removes a phone number from the title when the question starts with a digit', async () => {
		renderDraft();
		await userEvent.type( screen.getByLabelText( 'Title' ), ' 555-010-9999' );
		await userEvent.clear( screen.getByLabelText( 'Question' ) );
		await userEvent.type( screen.getByLabelText( 'Question' ), '2 days ago it broke' );
		await userEvent.click( screen.getByRole( 'button', { name: 'Remove 555-010-9999' } ) );

		expect( screen.getByLabelText( 'Title' ) ).toHaveValue( 'Homepage [removed]' );
	} );

	it( "can't be posted again when the chat reopens, even if it closed while posting", async () => {
		let resolvePost: ( response: unknown ) => void = () => {};
		( wpcomRequest as Mock ).mockReturnValue(
			new Promise( ( resolve ) => {
				resolvePost = resolve;
			} )
		);
		const { unmount } = renderDraft( { messageId: 2 } );
		await post();
		unmount();

		renderDraft( { messageId: 2 } );
		expect( screen.getByRole( 'button', { name: 'Posting…' } ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
		resolvePost( { success: true, topic_ID: 1, topic_URL: 'https://wordpress.com/forums/a/' } );

		expect( await screen.findByRole( 'link', { name: /View your post/ } ) ).toBeVisible();
		expect( trackEvent ).toHaveBeenCalledWith( 'forum_draft_posted', {
			is_edited: false,
			is_site_included: false,
		} );
	} );

	it( 'stays posted after the page reloads, without saving the question', async () => {
		const { unmount } = renderDraft( { messageId: 3 } );
		await userEvent.type( screen.getByLabelText( 'Title' ), ' broke' );
		await post();
		await screen.findByRole( 'link', { name: /View your post/ } );
		unmount();
		expect( JSON.stringify( { ...window.localStorage } ) ).not.toContain( 'How do I get it back?' );

		vi.resetModules();
		const { useForumDraftState } = await import( '../../../hooks/use-forum-draft-state' );
		const { result } = renderHook( () =>
			useForumDraftState( { title: 'Homepage', content: 'How do I get it back?' }, 3 )
		);

		expect( result.current[ 0 ] ).toMatchObject( {
			status: 'posted',
			title: 'Homepage broke',
			topicUrl: 'https://wordpress.com/forums/topic/homepage/',
		} );
	} );

	it( 'never sends or records anything for the mock', async () => {
		renderDraft( { isMock: true, messageId: 4 } );
		await post();

		expect(
			await screen.findByRole( 'link', { name: /View your post/ }, { timeout: 3000 } )
		).toBeVisible();
		expect( wpcomRequest ).not.toHaveBeenCalled();
		expect( trackEvent ).not.toHaveBeenCalled();
		expect( window.localStorage ).toHaveLength( 0 );
	} );
} );
