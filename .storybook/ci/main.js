import { globSync } from 'node:fs';
import path from 'node:path';
import { normalizeStories } from 'storybook/internal/common';
import rootConfig from '../main.js';

const root = path.join( import.meta.dirname, '../..' );

// Agenttic UI has its own Vite and CSS modules setup.
const mainFiles = globSync( [ '.storybook/main.js', 'packages/*/.storybook/main.{js,ts}' ], {
	cwd: root,
	exclude: [ 'packages/agenttic-ui/**' ],
} ).sort();

const storybooks = await Promise.all(
	mainFiles.map( async ( file ) => {
		const configDir = path.join( root, path.dirname( file ) );
		const { default: config } = await import( path.join( root, file ) );
		return { name: path.dirname( path.dirname( file ) ), configDir, config };
	} )
);

/**
 * Every Storybook in one build, so CI compiles their shared modules once. Only checks that they
 * build: all the previews' styles and decorators apply to every story.
 */
export default {
	...rootConfig,
	stories: storybooks.flatMap( ( { name, configDir, config } ) =>
		normalizeStories( config.stories, { configDir, workingDir: root } ).map(
			( { directory, files } ) => ( {
				directory: path.join( root, directory ),
				files,
				// Two packages can use the same story title.
				titlePrefix: name,
			} )
		)
	),
	addons: [ ...new Set( storybooks.flatMap( ( { config } ) => config.addons ) ) ],
	previewAnnotations: globSync(
		storybooks.map( ( { configDir } ) => path.join( configDir, 'preview.{js,jsx,ts,tsx}' ) )
	),
	viteFinal: ( config ) =>
		storybooks.reduce(
			async ( merged, storybook ) => storybook.config.viteFinal( await merged ),
			config
		),
};
