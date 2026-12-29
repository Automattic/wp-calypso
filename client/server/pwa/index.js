import express from 'express';
import getAssetFilePath from 'calypso/lib/get-asset-file-path';
import manifest from './manifest';

export default () => {
	const app = express();

	// manifest is part of PWA spec, and needs to be dynamic so we can inject l10n, branchName and other context
	app.get( '/calypso/manifest.json', manifest );

	// service-worker needs to be served from root to avoid scope issues
	app.use( '/service-worker.js', express.static( getAssetFilePath( 'service-worker.js' ) ) );

	return app;
};
