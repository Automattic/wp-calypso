const babelPlugins = require( '@babel/compat-data/plugins' );
const browserslist = require( 'browserslist' );
const CssMinimizerPlugin = require( 'css-minimizer-webpack-plugin' );
const { browserslistToTargets, Features } = require( 'lightningcss' );
const semver = require( 'semver' );
const TerserPlugin = require( 'terser-webpack-plugin' );

const supportedBrowsers = browserslist();

// The list of browsers to check, that are supported by babel compat-data.
// Babel compat-data also includes non-browser environments, which we want to exclude.
const browsersToCheck = [ 'chrome', 'opera', 'edge', 'firefox', 'safari', 'ios', 'ie' ];

// Check if a feature is supported by all browsers in the provided browserslist.
function isFeatureSupported( feature, browsers ) {
	const featureMinVersions = babelPlugins[ feature ];

	for ( const featureBrowser of browsersToCheck ) {
		let featureRange;

		if ( ! featureMinVersions[ featureBrowser ] ) {
			// No browser entry, which means no version of the browser supports the feature.
			featureRange = '>=999999';
		} else {
			featureRange = `>=${ featureMinVersions[ featureBrowser ] }`;
		}

		const listRanges = browsers.filter( ( b ) => b.startsWith( featureBrowser ) );

		for ( let listRange of listRanges ) {
			// Remove browser name from range.
			listRange = listRange.split( ' ' )[ 1 ];
			// Massage range syntax into something `semver` accepts.
			listRange = listRange.replace( '-', ' - ' );

			if ( ! semver.subset( listRange, featureRange ) ) {
				return false;
			}
		}
	}
	return true;
}

/**
 * Auxiliary method to help in picking an ECMAScript version based on a list
 * of supported browser versions.
 *
 * If Terser ever supports `browserslist`, this method will no longer be needed
 * and the world will be a better place.
 * @param {Array<string>} browsers The list of supported browsers.
 * @returns {number} The maximum supported ECMAScript version.
 */
function chooseTerserEcmaVersion( browsers ) {
	// Test for ES2015 features. If missing fall back to ES5.
	if (
		! isFeatureSupported( 'transform-arrow-functions', browsers ) ||
		! isFeatureSupported( 'transform-classes', browsers )
	) {
		return 5;
	}

	// Test for ES2016 features. If missing fall back to ES2015.
	if ( ! isFeatureSupported( 'transform-exponentiation-operator', browsers ) ) {
		return 2015;
	}

	// Test for ES2017 features. If missing fall back to ES2016.
	if ( ! isFeatureSupported( 'transform-async-to-generator', browsers ) ) {
		return 2016;
	}

	// Test for ES2018 features. If missing fall back to ES2017.
	if (
		! isFeatureSupported( 'transform-object-rest-spread', browsers ) ||
		! isFeatureSupported( 'transform-named-capturing-groups-regex', browsers ) ||
		! isFeatureSupported( 'transform-unicode-property-regex', browsers )
	) {
		return 2017;
	}

	// Test for ES2019 features. If missing fall back to ES2018.
	if ( ! isFeatureSupported( 'transform-optional-catch-binding', browsers ) ) {
		return 2018;
	}

	// Test for ES2020 features. If missing fall back to ES2019.
	if (
		! isFeatureSupported( 'transform-optional-chaining', browsers ) ||
		! isFeatureSupported( 'transform-nullish-coalescing-operator', browsers )
	) {
		return 2019;
	}

	// Looks like everything we tested for is supported, so default to latest
	// available ES spec that Terser can handle.
	return 2020;
}

// Lightning CSS keeps a `/*!` license comment only at the start of a file, so append the others
// it dropped. Appending leaves source map lines untouched. The plugin serializes this function, so
// it can only use what it requires itself.
async function lightningCssMinify( input, sourceMap, minimizerOptions ) {
	const result = await require( 'css-minimizer-webpack-plugin' ).lightningCssMinify(
		input,
		sourceMap,
		minimizerOptions
	);
	const [ code ] = Object.values( input );
	const dropped = new Set(
		( String( code ).match( /\/\*![\s\S]*?\*\//g ) ?? [] ).filter(
			// RTL directives are spent: the RTL stylesheet is generated before minification.
			( comment ) => ! comment.startsWith( '/*!rtl:' ) && ! result.code.includes( comment )
		)
	);
	if ( dropped.size ) {
		result.code += '\n' + [ ...dropped ].join( '\n' );
	}
	return result;
}
lightningCssMinify.supportsWorkerThreads = () => false;

/**
 * Returns an array containing a Terser plugin object to be used in Webpack minification.
 * @see https://github.com/webpack-contrib/terser-webpack-plugin for complete descriptions of options.
 * @param {Object} options Options
 * @param options.terserOptions Options for Terser plugin
 * @param options.cssMinimizerOptions Lightning CSS `transform` options
 * @param options.extractComments Whether to extract comments into a separate LICENSE file (defaults to false)
 * @param options.parallel Whether to run minifiers in parallel (defaults to true)
 * @returns {Object[]}     Terser plugin object to be used in Webpack minification.
 */
module.exports = ( {
	terserOptions = {},
	cssMinimizerOptions = {},
	parallel = true,
	extractComments = false,
} = {} ) => {
	terserOptions = {
		// SWC's own default. terser-webpack-plugin 5.6+ switches it to keeping license comments unless set.
		format: { comments: false },
		compress: true,
		mangle: {
			reserved: [ '__', '_n', '_nx', '_x' ],
		},
		ecma: chooseTerserEcmaVersion( supportedBrowsers ),
		safari10: supportedBrowsers.some(
			( browser ) => browser.includes( 'safari 10' ) || browser.includes( 'ios_saf 10' )
		),
		...terserOptions,
	};
	cssMinimizerOptions = {
		targets: browserslistToTargets( supportedBrowsers ),
		// Its fallback reads variables set only under a `color-scheme` from the same stylesheet,
		// which hosts and portals lack, so every color would be invalid.
		exclude: Features.LightDark,
		// Range syntax needs Safari 16.4 and Chrome 104, older than the browsers Calypso still admits.
		include: Features.MediaRangeSyntax,
		...cssMinimizerOptions,
	};

	return [
		new TerserPlugin( {
			// SWC handles parallelization internally.
			parallel,
			extractComments,
			terserOptions,
			minify: TerserPlugin.swcMinify,
		} ),
		new CssMinimizerPlugin( {
			parallel,
			minify: lightningCssMinify,
			minimizerOptions: cssMinimizerOptions,
		} ),
	];
};
