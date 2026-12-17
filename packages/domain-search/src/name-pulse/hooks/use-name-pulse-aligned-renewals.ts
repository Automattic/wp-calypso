import { useRefEffect } from '@wordpress/compose';

const isWrapped = ( renewal: HTMLElement ) => {
	const firstItem = renewal.parentElement?.firstElementChild as HTMLElement;

	return renewal.offsetTop > firstItem.offsetTop + firstItem.offsetHeight / 2;
};

/**
 * Ref for the card grid. When the renewal price of one card wraps onto its own
 * line, `data-stack-renewals` moves it there in every card.
 */
export const useNamePulseAlignedRenewals = () =>
	useRefEffect< HTMLDivElement >( ( grid ) => {
		const measure = () => {
			// The attribute forces the wrap, so measure the natural layout without it.
			grid.removeAttribute( 'data-stack-renewals' );

			const renewals = Array.from(
				grid.querySelectorAll< HTMLElement >( '.name-pulse-row__renewal' )
			);

			grid.toggleAttribute( 'data-stack-renewals', renewals.some( isWrapped ) );
		};

		measure();

		const resizeObserver = new ResizeObserver( measure );
		resizeObserver.observe( grid );

		// Rows load their prices on their own, without rendering the grid again.
		const mutationObserver = new MutationObserver( measure );
		mutationObserver.observe( grid, { childList: true, characterData: true, subtree: true } );

		return () => {
			resizeObserver.disconnect();
			mutationObserver.disconnect();
		};
	}, [] );
