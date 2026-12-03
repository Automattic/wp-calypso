import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';
import { detectUploadKind } from '../detect-upload-kind';

const zipOf = async ( paths: string[] ) => {
	const writer = new ZipWriter( new BlobWriter( 'application/zip' ) );
	for ( const path of paths ) {
		await writer.add( path, new TextReader( 'x' ) );
	}
	return new File( [ await writer.close() ], 'site.zip' );
};

describe( 'detectUploadKind', () => {
	it.each( [
		[ 'static', [ 'index.html', 'wp-content/themes/astra/style.css' ] ],
		[ 'wordpress', [ 'wp-content/database/.ht.sqlite', 'wp-config.php' ] ],
		[ 'wordpress', [ 'wp-content/database/.ht.a1b2/.ht.sqlite', 'wp-content/uploads/a.jpg' ] ],
		[ 'wordpress', [ 'blueprint.json', 'index.html' ] ],
		[ 'wordpress', [ 'export.xml' ] ],
		[ 'wordpress-backup', [ 'public_html/wp-config.php', 'public_html/index.html' ] ],
		[ 'wordpress-backup', [ 'wp-content/uploads/a.jpg', 'database.sql' ] ],
	] )( 'reads %s from a zip of %j', async ( kind, paths ) => {
		expect( await detectUploadKind( await zipOf( paths ) ) ).toBe( kind );
	} );

	it.each( [
		[ 'wordpress', 'export.XML' ],
		[ 'wpress', 'site.wpress' ],
		[ 'static', 'not-a-zip.zip' ],
	] )( 'reads %s from %s by name or as an unreadable zip', async ( kind, name ) => {
		expect( await detectUploadKind( new File( [ 'plain text' ], name ) ) ).toBe( kind );
	} );
} );
