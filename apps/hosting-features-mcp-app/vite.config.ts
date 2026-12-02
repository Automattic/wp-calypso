import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig( {
	base: './',
	plugins: [ react(), viteSingleFile() ],
	resolve: { conditions: [ 'calypso:src', 'module', 'browser', 'development|production' ] },
	define: { __i18n_text_domain__: JSON.stringify( 'default' ) },
	build: {
		outDir: 'dist',
		rollupOptions: { input: 'hosting-activation.html' },
	},
} );
