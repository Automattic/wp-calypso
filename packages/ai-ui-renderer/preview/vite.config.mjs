import dsTokenFallbacks from '@wordpress/theme-build-tools/postcss-plugins/postcss-ds-token-fallbacks';
import { defineConfig } from 'vite';

export default defineConfig( {
	css: { postcss: { plugins: [ dsTokenFallbacks ] } },
} );
