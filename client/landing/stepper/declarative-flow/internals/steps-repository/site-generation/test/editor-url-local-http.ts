/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url": "http://localhost:3000/"}
 */

import { getEditorUrlFromStatus } from '../editor-url';

it( 'allows HTTP for the current host during local HTTP development', () => {
	expect( getEditorUrlFromStatus( 'http://localhost:3000/wp-admin/site-editor.php' ) ).toBe(
		'http://localhost:3000/wp-admin/site-editor.php'
	);
	expect(
		getEditorUrlFromStatus( 'http://custom-domain.com/wp-admin/site-editor.php' )
	).toBeNull();
} );
