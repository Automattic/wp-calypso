/**
 * @vitest-environment jsdom
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type MockedFunction, vi } from 'vitest';
import { BackupDetailsLinksContext, renderFormattedContent, createFormattedBlock } from '..';
import isA8CForAgencies from '../../../../../../lib/a8c-for-agencies/is-a8c-for-agencies';
import isJetpackCloud from '../../../../../../lib/jetpack/is-jetpack-cloud';
import { isDashboardBackport } from '../../../../../utils/is-dashboard-backport';
import type { ActivityBlockContent, ActivityBlockMeta } from '../types';

vi.mock( '../../../../../../lib/jetpack/is-jetpack-cloud', () => ( { default: vi.fn() } ) );
vi.mock( '../../../../../../lib/a8c-for-agencies/is-a8c-for-agencies', () => ( {
	default: vi.fn(),
} ) );
vi.mock( '../../../../../utils/is-dashboard-backport', () => ( {
	isDashboardBackport: vi.fn(),
} ) );

const mockedIsJetpackCloud = isJetpackCloud as MockedFunction< typeof isJetpackCloud >;
const mockedIsA8CForAgencies = isA8CForAgencies as MockedFunction< typeof isA8CForAgencies >;
const mockedIsDashboardBackport = isDashboardBackport as MockedFunction<
	typeof isDashboardBackport
>;

const adminUrl = 'https://example.com/wp-admin/';

const renderFormatted = (
	items: ActivityBlockContent | ActivityBlockContent[],
	{
		onClick = () => null,
		meta = {},
		backupDetailsLinks = false,
	}: {
		onClick?: ( event: unknown ) => void | null;
		meta?: ActivityBlockMeta;
		backupDetailsLinks?: boolean;
	} = {}
) => {
	const arrayItems = Array.isArray( items ) ? items : [ items ];
	return render(
		<BackupDetailsLinksContext.Provider value={ backupDetailsLinks }>
			<div data-testid="formatted-content">
				{ renderFormattedContent( {
					items: arrayItems,
					onClick,
					meta,
				} ) }
			</div>
		</BackupDetailsLinksContext.Provider>
	);
};

describe( 'FormattedBlock renderer', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( 'renders string content as-is', () => {
		renderFormatted( 'plain text' );

		expect( screen.getByText( 'plain text' ) ).toBeInTheDocument();
	} );

	test( 'renders nested children when block type is undefined', () => {
		const { getByTestId } = renderFormatted( {
			children: [ 'example1', { text: 'main' }, { children: [ 'child1', 'child2' ] } ],
		} );

		const wrapper = getByTestId( 'formatted-content' );
		expect( wrapper.textContent ).toContain( 'example1' );
		expect( wrapper.textContent ).toContain( 'main' );
		expect( wrapper.textContent ).toContain( 'child1' );
		expect( wrapper.textContent ).toContain( 'child2' );
	} );

	test( 'passes onClick handlers to block elements', async () => {
		const user = userEvent.setup();
		const handleClick = vi.fn( ( event: unknown ) => {
			if (
				event &&
				typeof ( event as { preventDefault?: () => void } ).preventDefault === 'function'
			) {
				( event as { preventDefault?: () => void } ).preventDefault?.();
			}
		} );

		renderFormatted(
			{
				type: 'link',
				url: 'https://wordpress.com/example',
				children: [ 'Click me' ],
			},
			{ onClick: handleClick }
		);

		await user.click( screen.getByRole( 'link' ) );

		expect( handleClick ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'renders supported block types with appropriate elements', () => {
		renderFormatted( { type: 'b', children: [ 'bold text' ] } );

		const strong = screen.getByText( 'bold text' );
		expect( strong.tagName ).toBe( 'STRONG' );
	} );
} );

describe( 'Link blocks', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test.each( [
		[ 'Jetpack Cloud', true, false ],
		[ 'A4A', false, true ],
	] )( 'does not render wordpress.com links inside %s', ( _, isJetpack, isA4A ) => {
		mockedIsJetpackCloud.mockReturnValue( isJetpack );
		mockedIsA8CForAgencies.mockReturnValue( isA4A );

		renderFormatted( {
			type: 'link',
			url: 'https://wordpress.com/path',
			children: [ 'WordPress link' ],
		} );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'WordPress link' ) ).toBeInTheDocument();
	} );

	test.each( [ false, true ] )(
		'renders external links unchanged when isJetpackCloud() === %s',
		( isJetpack ) => {
			mockedIsJetpackCloud.mockReturnValue( isJetpack );
			mockedIsA8CForAgencies.mockReturnValue( false );

			renderFormatted( {
				type: 'link',
				url: 'https://example.com/path',
				children: [ 'External' ],
			} );

			const link = screen.getByRole( 'link' );
			expect( link ).toHaveAttribute( 'href', 'https://example.com/path' );
			expect( link ).toHaveAttribute( 'target', '_blank' );
			expect( link ).not.toHaveAttribute( 'rel' );
		}
	);
} );

describe( 'Backup blocks', () => {
	const backup = {
		type: 'backup',
		text: 'October 17, 1:38 pm',
		siteSlug: 'example.com',
		rewindId: '1792244435.274',
		children: [ 'October 17, 1:38 pm' ],
	};

	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( "opens the backup's details in a dashboard that links to them", () => {
		mockedIsDashboardBackport.mockReturnValue( false );
		renderFormatted( backup, { backupDetailsLinks: true } );

		expect( screen.getByRole( 'link', { name: 'October 17, 1:38 pm' } ) ).toHaveAttribute(
			'href',
			'/sites/example.com/backups/1792244435.274'
		);
	} );

	test.each( [
		[ 'a dashboard that does not link to backup details', false, false ],
		[ 'a dashboard backport', true, true ],
	] )( 'opens the Backup page in %s', ( _label, isBackport, backupDetailsLinks ) => {
		mockedIsDashboardBackport.mockReturnValue( isBackport );
		renderFormatted( backup, { backupDetailsLinks } );

		expect( screen.getByRole( 'link', { name: 'October 17, 1:38 pm' } ) ).toHaveAttribute(
			'href',
			expect.stringMatching( /\/backup\/example\.com$/ )
		);
	} );
} );

describe( 'Post blocks', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( 'links to the wp-admin post editor', () => {
		renderFormatted(
			{
				type: 'post',
				siteId: 1,
				postId: 10,
				children: [ 'Published post' ],
			},
			{ meta: { adminUrl } }
		);

		const link = screen.getByRole( 'link' );
		expect( link ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/post.php?post=10&action=edit'
		);
		expect( link ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'renders plain text when the admin URL is unknown', () => {
		renderFormatted( { type: 'post', siteId: 1, postId: 10, children: [ 'Plain post' ] } );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Plain post' ) ).toBeVisible();
	} );

	test.each( [
		[ 'Jetpack Cloud', true, false ],
		[ 'A4A', false, true ],
	] )( 'renders plain text inside %s', ( _, isJetpack, isA4A ) => {
		mockedIsJetpackCloud.mockReturnValue( isJetpack );
		mockedIsA8CForAgencies.mockReturnValue( isA4A );

		renderFormatted(
			{
				type: 'post',
				siteId: 1,
				postId: 10,
				children: [ 'Plain post' ],
			},
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Plain post' ) ).toBeInTheDocument();
	} );
} );

describe( 'Media blocks', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( 'links to the wp-admin media item', () => {
		renderFormatted(
			{ type: 'media', siteId: 1, mediaId: 42, children: [ 'photo.jpg' ] },
			{ meta: { adminUrl } }
		);

		const link = screen.getByRole( 'link' );
		expect( link ).toHaveAttribute( 'href', 'https://example.com/wp-admin/upload.php?item=42' );
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( link ).toHaveAttribute( 'data-section', 'media' );
	} );

	test( 'renders plain text when the admin URL is unknown', () => {
		renderFormatted( { type: 'media', siteId: 1, mediaId: 42, children: [ 'photo.jpg' ] } );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'photo.jpg' ) ).toBeVisible();
	} );

	test.each( [
		[ 'Jetpack Cloud', true, false ],
		[ 'A4A', false, true ],
	] )( 'renders plain text inside %s', ( _, isJetpack, isA4A ) => {
		mockedIsJetpackCloud.mockReturnValue( isJetpack );
		mockedIsA8CForAgencies.mockReturnValue( isA4A );

		renderFormatted(
			{ type: 'media', siteId: 1, mediaId: 42, children: [ 'photo.jpg' ] },
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'photo.jpg' ) ).toBeVisible();
	} );
} );

describe( 'Comment blocks', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( 'links to the wp-admin comment editor', () => {
		renderFormatted(
			{
				type: 'comment',
				siteId: 'site',
				postId: 'post',
				commentId: 5,
				children: [ 'A comment' ],
			},
			{ meta: { adminUrl } }
		);

		const link = screen.getByRole( 'link' );
		expect( link ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/comment.php?action=editcomment&c=5'
		);
		expect( link ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'renders plain text when the admin URL is unknown', () => {
		renderFormatted( { type: 'comment', commentId: 5, children: [ 'A comment' ] } );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'A comment' ) ).toBeVisible();
	} );

	test.each( [
		[ 'Jetpack Cloud', true, false ],
		[ 'A4A', false, true ],
	] )( 'renders plain text inside %s', ( _, isJetpack, isA4A ) => {
		mockedIsJetpackCloud.mockReturnValue( isJetpack );
		mockedIsA8CForAgencies.mockReturnValue( isA4A );

		renderFormatted(
			{
				type: 'comment',
				siteId: 'site',
				postId: 'post',
				commentId: 'comment',
				children: [ 'A comment' ],
			},
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'A comment' ) ).toBeInTheDocument();
	} );
} );

describe( 'Person blocks', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( 'links to the wp-admin user editor', () => {
		renderFormatted(
			{
				type: 'person',
				siteId: 'site_id',
				userId: 3,
				name: 'tony',
				children: [ 'Tony Stark' ],
			},
			{ meta: { adminUrl } }
		);

		const link = screen.getByRole( 'link' );
		expect( link ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/user-edit.php?user_id=3'
		);
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( link ).toHaveTextContent( 'Tony Stark' );
		expect( link.querySelector( 'strong' ) ).not.toBeInTheDocument();
	} );

	test( 'renders plain text when the admin URL is unknown', () => {
		renderFormatted( {
			type: 'person',
			siteId: 'site_id',
			userId: 3,
			children: [ 'Tony Stark' ],
		} );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Tony Stark' ) ).toBeVisible();
	} );

	test( 'renders plain text when the user ID is unknown', () => {
		renderFormatted(
			{ type: 'person', siteId: 'site_id', name: 'tony', children: [ 'Tony Stark' ] },
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Tony Stark' ) ).toBeVisible();
	} );

	test.each( [
		[ 'Jetpack Cloud', true, false ],
		[ 'A4A', false, true ],
	] )( 'renders plain text inside %s', ( _, isJetpack, isA4A ) => {
		mockedIsJetpackCloud.mockReturnValue( isJetpack );
		mockedIsA8CForAgencies.mockReturnValue( isA4A );

		renderFormatted(
			{
				type: 'person',
				siteId: 'site_id',
				userId: 3,
				children: [ 'Tony Stark' ],
			},
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Tony Stark' ) ).toBeVisible();
	} );
} );

describe( 'Plugin blocks', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( 'links to the wp-admin plugins screen, searching for the plugin', () => {
		renderFormatted(
			{
				type: 'plugin',
				pluginSlug: 'plugin-slug',
				siteSlug: 'site-slug',
				children: [ 'A plugin' ],
			},
			{ meta: { adminUrl } }
		);

		const link = screen.getByRole( 'link' );
		expect( link ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/plugins.php?s=plugin-slug'
		);
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( link ).not.toHaveAttribute( 'rel' );
	} );

	test( 'adds a trailing slash to the admin URL', () => {
		renderFormatted(
			{ type: 'plugin', pluginSlug: 'plugin-slug', children: [ 'A plugin' ] },
			{ meta: { adminUrl: 'https://example.com/wp-admin' } }
		);

		expect( screen.getByRole( 'link' ) ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/plugins.php?s=plugin-slug'
		);
	} );

	test( 'renders plain text when the plugin slug is unknown', () => {
		renderFormatted(
			{ type: 'plugin', siteSlug: 'site-slug', children: [ 'A plugin' ] },
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'A plugin' ) ).toBeVisible();
	} );

	test( 'renders plain text when the admin URL is unknown', () => {
		renderFormatted( {
			type: 'plugin',
			pluginSlug: 'plugin-slug',
			siteSlug: 'site-slug',
			children: [ 'A plugin' ],
		} );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'A plugin' ) ).toBeVisible();
	} );

	test.each( [
		[ 'Jetpack Cloud', true, false ],
		[ 'A4A', false, true ],
	] )( 'renders plain text inside %s', ( _, isJetpack, isA4A ) => {
		mockedIsJetpackCloud.mockReturnValue( isJetpack );
		mockedIsA8CForAgencies.mockReturnValue( isA4A );

		renderFormatted(
			{
				type: 'plugin',
				pluginSlug: 'plugin-slug',
				siteSlug: 'site-slug',
				children: [ 'A plugin' ],
			},
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'A plugin' ) ).toBeVisible();
	} );
} );

describe( 'Theme blocks', () => {
	beforeEach( () => {
		mockedIsJetpackCloud.mockReturnValue( false );
		mockedIsA8CForAgencies.mockReturnValue( false );
	} );

	test( 'links wordpress.com themes to the wp-admin themes screen', () => {
		renderFormatted(
			{
				type: 'theme',
				themeUri: 'https://wordpress.com/themes/example',
				themeSlug: 'example',
				siteSlug: 'site-slug',
				children: [ 'Theme name' ],
			},
			{ meta: { adminUrl } }
		);

		const link = screen.getByRole( 'link' );
		expect( link ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/themes.php?theme=example'
		);
		expect( link ).toHaveAttribute( 'target', '_blank' );
	} );

	test( 'renders plain text for wordpress.com themes when the admin URL is unknown', () => {
		renderFormatted( {
			type: 'theme',
			themeUri: 'https://wordpress.com/themes/example',
			themeSlug: 'example',
			children: [ 'Theme name' ],
		} );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Theme name' ) ).toBeVisible();
	} );

	test.each( [
		[ 'Jetpack Cloud', true, false ],
		[ 'A4A', false, true ],
	] )( 'renders plain text inside %s', ( _, isJetpack, isA4A ) => {
		mockedIsJetpackCloud.mockReturnValue( isJetpack );
		mockedIsA8CForAgencies.mockReturnValue( isA4A );

		renderFormatted(
			{
				type: 'theme',
				themeUri: 'https://wordpress.com/themes/example',
				themeSlug: 'example',
				siteSlug: 'site-slug',
				children: [ 'Theme name' ],
			},
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Theme name' ) ).toBeInTheDocument();
	} );

	test( 'links external themes to the wp-admin themes screen too', () => {
		renderFormatted(
			{
				type: 'theme',
				themeUri: 'https://example.com/theme',
				themeSlug: 'external',
				children: [ 'External theme' ],
			},
			{ meta: { adminUrl } }
		);

		expect( screen.getByRole( 'link' ) ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/themes.php?theme=external'
		);
	} );

	test( 'renders plain text when the theme slug is unknown', () => {
		renderFormatted(
			{
				type: 'theme',
				themeUri: 'https://example.com/theme',
				children: [ 'No link theme' ],
			},
			{ meta: { adminUrl } }
		);

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'No link theme' ) ).toBeInTheDocument();
	} );
} );

// These are previous tests that were part of the notes-formatted-block test suite
describe( 'createFormattedBlock', () => {
	test( 'renders string content without using a custom block if content type is undefined', () => {
		const MockBlockMapping = createFormattedBlock( {
			//@ts-ignore backport of previous testing suite, not typed. Added for backward compatibility
			myBlock: ( props ) => <div { ...props }>MyFakeBlock</div>,
		} );

		const children = [
			'example1',
			{
				text: 'main',
			},
			{
				children: [ 'children1', 'children2' ],
			},
		];

		render( <MockBlockMapping content={ { children } } meta={ {} } onClick={ vi.fn() } /> );

		const customBlock = screen.queryByText( 'MyFakeBlock' );
		const block = screen.getByText( /example1/ );

		expect( customBlock ).not.toBeInTheDocument();

		expect( block ).toBeInTheDocument();
		expect( block ).toHaveTextContent( 'main' );
		expect( block ).toHaveTextContent( 'children1' );
		expect( block ).toHaveTextContent( 'children2' );
	} );

	test( 'handles a click if `onClick` prop is passed', async () => {
		userEvent.setup();

		const MockBlockMapping = createFormattedBlock( {
			//@ts-ignore backport of previous testing suite, not typed. Added for backward compatibility
			myBlock: ( props ) => <div { ...props }>MyFakeBlock</div>,
		} );

		const content = { type: 'myBlock', children: [ 'children1', 'children2' ] };

		const onClick = vi.fn();

		render( <MockBlockMapping content={ content } onClick={ onClick } meta={ {} } /> );

		await userEvent.click( screen.getByText( /MyFakeBlock/ ) );

		expect( onClick ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'renders the correct block if the content type is supported', () => {
		const MockBlockMapping = createFormattedBlock( {
			myBlock: ( props ) => (
				//@ts-ignore backport of previous testing suite, not typed. Added for backward compatibility
				<div { ...props }>
					MyFakeBlock
					{ props.children }
				</div>
			),
		} );

		const content = { type: 'myBlock', children: [ 'children1', 'children2' ] };

		render( <MockBlockMapping content={ content } meta={ {} } onClick={ vi.fn() } /> );

		const block = screen.getByText( /MyFakeBlock/ );

		expect( block ).toBeInTheDocument();
		expect( block ).toHaveTextContent( 'children1' );
		expect( block ).toHaveTextContent( 'children2' );
	} );
} );
