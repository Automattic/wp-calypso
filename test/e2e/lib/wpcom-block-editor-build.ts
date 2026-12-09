import path from 'node:path';
import {
	envVariables,
	readWpcomBlockEditorFilesServed,
	serveWpcomBlockEditorBuild,
} from '@automattic/calypso-e2e';
import type { BrowserContext } from '@playwright/test';

/**
 * Where workers record the wpcom-block-editor files they served from the local build.
 */
export const SERVED_RECORD_DIR = path.resolve(
	__dirname,
	'..',
	'output',
	'wpcom-block-editor-served'
);

/**
 * Serves the wpcom-block-editor build in `WPCOM_BLOCK_EDITOR_DIST_DIR`, when set,
 * in place of the one on widgets.wp.com. Returns the teardown.
 */
export async function serveLocalBlockEditorBuild(
	context: BrowserContext
): Promise< () => Promise< void > > {
	const distDir = envVariables.WPCOM_BLOCK_EDITOR_DIST_DIR;
	if ( ! distDir ) {
		return async () => {};
	}
	return serveWpcomBlockEditorBuild( context, distDir, SERVED_RECORD_DIR );
}

/**
 * Fails the run when `WPCOM_BLOCK_EDITOR_DIST_DIR` is set but no test loaded a file
 * from it: the specs then ran on the production copy, and a pass would say nothing
 * about the build. Logs what was served either way, as the build log's proof.
 */
export function checkLocalBlockEditorBuildServed(): void {
	if ( ! envVariables.WPCOM_BLOCK_EDITOR_DIST_DIR ) {
		return;
	}

	const served = readWpcomBlockEditorFilesServed( SERVED_RECORD_DIR );
	console.log(
		`[wpcom-block-editor] Served ${ served.length } file(s) from the local build${
			served.length ? `: ${ served.join( ', ' ) }` : ''
		}`
	);
	if ( served.length ) {
		return;
	}

	const message = 'No wpcom-block-editor file was served from the local build';
	// The E2E builds ignore the runner's exit code so muted tests can pass, so a
	// buildProblem is what fails the TeamCity build.
	const teamcityPrefix = '##' + 'teamcity';
	console.log(
		`${ teamcityPrefix }[buildProblem description='${ message }' identity='wpcom_block_editor_not_served']`
	);
	throw new Error( `${ message }: the tests ran on the widgets.wp.com copy.` );
}
