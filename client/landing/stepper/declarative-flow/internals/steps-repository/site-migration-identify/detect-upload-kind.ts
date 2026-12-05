import { BlobReader, ZipReader } from '@zip.js/zip.js';

/**
 * Which importer takes an uploaded file:
 * - `static`: HTML files, for the static site import.
 * - `wordpress`: a WordPress export (WXR) or a Playground/Studio export, for the WordPress importer.
 * - `wordpress-backup`: a host backup with a MySQL database, which no importer reads yet.
 * - `wpress`: an All-in-One WP Migration file, which the WordPress importer refuses.
 */
export type UploadKind = 'static' | 'wordpress' | 'wordpress-backup' | 'wpress';

// The SQLite database of a Playground or Studio export; see Import_Upload::zip_has_sqlite_database().
const PLAYGROUND_DATABASE =
	/^wp-content\/database\/(\.ht\.sqlite(\.php)?|db-path\.php|\.ht\.sqlite\.lock|\.ht\.[^/]+\/\.ht\.sqlite(\.php)?)$/;
// Files only a WordPress install holds, at the top of the zip or one folder down.
const WORDPRESS_INSTALL = /^([^/]+\/)?(wp-config\.php|wp-load\.php|wp-includes\/version\.php)$/;

/**
 * Pick the importer for a file by its name and, for a zip, its file list.
 * Only the zip's central directory is read, not its contents.
 */
export async function detectUploadKind( file: File ): Promise< UploadKind > {
	const name = file.name.toLowerCase();
	if ( name.endsWith( '.wpress' ) ) {
		return 'wpress';
	}
	if ( name.endsWith( '.xml' ) ) {
		return 'wordpress';
	}

	let paths: string[];
	const reader = new ZipReader( new BlobReader( file ) );
	try {
		paths = ( await reader.getEntries() )
			.filter( ( entry ) => ! entry.directory )
			.map( ( entry ) => entry.filename.replace( /\\/g, '/' ) );
	} catch {
		// Not a readable zip: the static import answers with its own error.
		return 'static';
	} finally {
		await reader.close().catch( () => {} );
	}

	if (
		paths.some( ( path ) => PLAYGROUND_DATABASE.test( path ) ) ||
		paths.includes( 'blueprint.json' )
	) {
		return 'wordpress';
	}
	if ( paths.some( ( path ) => WORDPRESS_INSTALL.test( path ) || /\.sql(\.gz)?$/i.test( path ) ) ) {
		return 'wordpress-backup';
	}
	const hasHtml = paths.some( ( path ) => /\.html?$/i.test( path ) );
	if ( ! hasHtml && paths.some( ( path ) => /\.xml$/i.test( path ) ) ) {
		return 'wordpress';
	}

	return 'static';
}
