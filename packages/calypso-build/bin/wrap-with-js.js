/**
 * Wraps translations with the code needed to inject them in a WP context. This allows us to enqueue the translations via HTTPS (not via filesystem).
 *
 * Strings the page has already translated in the domain keep the page's translation, so an app
 * loaded into WordPress's `default` domain doesn't reword core's strings.
 * @param {Object} translations the translations object.
 * @param {string} domain the textdomain. Defauts to 'default'.
 * @returns {string} the wrapped translations.
 */
function wrapWithJS( translations, domain = 'default' ) {
	return `( function( domain, translations ) {
	const { localeData } = translations;
	localeData[""].domain = domain;
	const existing = wp.i18n.getLocaleData ? wp.i18n.getLocaleData( domain ) : {};
	for ( const key in existing ) {
		if ( key ) {
			delete localeData[ key ];
		}
	}
	wp.i18n.setLocaleData( localeData, domain );
} )( "${ domain }", { localeData: ${ JSON.stringify( translations ) } } )`;
}

module.exports = { wrapWithJS };
