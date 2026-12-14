/**
 * Navigates the current page. Call these through the object, so tests can replace them with
 * `vi.spyOn( browserLocation, 'assign' )`: jsdom doesn't let tests mock `window.location`.
 */
export const browserLocation = {
	assign: ( url: string | URL ): void => window.location.assign( url ),
	replace: ( url: string | URL ): void => window.location.replace( url ),
	reload: (): void => window.location.reload(),
};
