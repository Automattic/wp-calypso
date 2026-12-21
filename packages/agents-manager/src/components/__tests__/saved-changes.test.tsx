import { render, screen } from '@testing-library/react';
import SavedChanges from '../saved-changes';

describe( 'SavedChanges', () => {
	it( 'lists each change with its links', () => {
		render(
			<SavedChanges
				changes={ [
					{
						summary: 'Updated the post “Foo”',
						links: [
							{ label: 'Edit', url: '/wp-admin/post.php?post=5&action=edit' },
							{ label: 'Preview', url: `${ window.location.origin }/?p=5&preview=true` },
						],
					},
					{ summary: 'Updated your site settings' },
				] }
			/>
		);

		expect( screen.getByRole( 'list', { name: 'Saved to your site' } ) ).toBeVisible();
		expect( screen.getByText( 'Updated the post “Foo”', { exact: false } ) ).toBeVisible();
		expect( screen.getByText( 'Updated your site settings' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Edit' } ) ).toHaveAttribute(
			'href',
			`${ window.location.origin }/wp-admin/post.php?post=5&action=edit`
		);
		expect( screen.getByRole( 'link', { name: 'Preview' } ) ).toHaveAttribute(
			'href',
			`${ window.location.origin }/?p=5&preview=true`
		);
	} );

	it.each( [ 'https://example.com/wp-admin/', 'javascript:alert(1)' ] )(
		'does not link to `%s`',
		( url ) => {
			render(
				<SavedChanges
					changes={ [ { summary: 'Changed menus', links: [ { label: 'Open', url } ] } ] }
				/>
			);

			expect( screen.getByText( 'Changed menus', { exact: false } ) ).toBeVisible();
			expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		}
	);

	it( 'renders a summary as text, not markup', () => {
		render( <SavedChanges changes={ [ { summary: '<b>Bold</b> **title**' } ] } /> );

		expect( screen.getByText( '<b>Bold</b> **title**' ) ).toBeVisible();
	} );
} );
