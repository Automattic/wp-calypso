// Pages are not framable outside Calypso's own origin, with two exceptions. A development
// server lets a local tool (the site-builder cockpit) frame the build-wow generation screen to
// show it beside its own. And the Help Center's own page is framed by the sites it helps with.
const LOCAL_FRAMEABLE_PATHS = [ '/setup/ai-site-builder-spec/site-generation' ];

const LOCAL_FRAME_ANCESTORS =
	"frame-ancestors 'self' http://localhost:* http://127.0.0.1:* http://*.localhost:*";

const HELP_CENTER_EMBED_FLAG = 'help-center/iframe-popup';

// Where a `flags` query argument turns a feature on, as it does on the client.
const FLAG_ENVIRONMENTS = [ 'development', 'wpcalypso', 'horizon', 'stage' ];

// Those sites can be on any domain, so the header can't list them: the page itself checks which
// site frames it before it shows anything.
const HELP_CENTER_FRAME_ANCESTORS = "frame-ancestors 'self' https:";

function isHelpCenterFrame( { path, query } ) {
	return path === '/help' && !! query && 'iframe' in query;
}

function hasHelpCenterEmbedFlag( { env, query, isCalypsoLive } ) {
	const flags = typeof query?.flags === 'string' ? query.flags.split( ',' ) : [];

	return (
		( isCalypsoLive || FLAG_ENVIRONMENTS.includes( env ) ) &&
		flags.includes( HELP_CENTER_EMBED_FLAG )
	);
}

// Both the config environment and the build mode must be development, so a
// deployed container needs two settings wrong, not one, to be framable.
export function getFrameHeaders( {
	env,
	nodeEnv,
	path,
	query,
	isHelpCenterEmbedEnabled = false,
	isCalypsoLive = false,
} ) {
	const isLocal = env === 'development' && nodeEnv === 'development';

	if ( isLocal && LOCAL_FRAMEABLE_PATHS.includes( path ) ) {
		return { 'Content-Security-Policy': LOCAL_FRAME_ANCESTORS };
	}

	if (
		isHelpCenterFrame( { path, query } ) &&
		( isHelpCenterEmbedEnabled || hasHelpCenterEmbedFlag( { env, query, isCalypsoLive } ) )
	) {
		return {
			'Content-Security-Policy': isLocal
				? `${ HELP_CENTER_FRAME_ANCESTORS } http://localhost:* http://*.localhost:*`
				: HELP_CENTER_FRAME_ANCESTORS,
		};
	}

	return { 'X-Frame-Options': 'SAMEORIGIN' };
}
