/**
 * Retruns true if the questioned site is a WPCOM Atomic site.
 * @param {Object} state the global state tree
 * @param {number|null|undefined} siteId the questioned site ID.
 * @returns {boolean} Whether the site is a WPCOM Atomic site.
 */
export default ( state, siteId ) =>
	state?.sites?.items?.[ siteId ]?.options?.is_wpcom_atomic ?? false;
