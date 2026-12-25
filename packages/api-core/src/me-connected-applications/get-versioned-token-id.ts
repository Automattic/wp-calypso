import type { ConnectedApplication } from './types';

export const getVersionedTokenId = ( { ID, oauth_version }: ConnectedApplication ) =>
	`${ oauth_version }:${ ID }`;
