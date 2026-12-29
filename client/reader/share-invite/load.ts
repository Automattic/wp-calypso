export const loadReaderShareInvite = () =>
	import( /* webpackChunkName: "async-reader-share-invite" */ './index' ).then( ( module ) => ( {
		default: module.ReaderShareInvite,
	} ) );
