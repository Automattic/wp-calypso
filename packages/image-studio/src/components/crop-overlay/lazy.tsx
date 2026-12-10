import { Component, type ComponentType, lazy, Suspense } from '@wordpress/element';
import LoadingSpinner from '../loading-spinner';
import type { CropOverlayProps } from './index';

const RETRY_DELAY_MS = 500;

type CropOverlayLoader = () => Promise< { default: ComponentType< CropOverlayProps > } >;

const loadCropOverlay: CropOverlayLoader = () =>
	import( /* webpackChunkName: "crop-overlay" */ './index' ).then( ( module ) => ( {
		default: module.CropOverlay,
	} ) );

// `lazy()` caches a rejected import, so retry once after a pause, and start over after a failure.
export function createLazyCropOverlay(
	load: CropOverlayLoader = loadCropOverlay,
	retryDelayMs = RETRY_DELAY_MS
) {
	const makeLazy = () =>
		lazy( () =>
			load().catch( () =>
				new Promise( ( resolve ) => setTimeout( resolve, retryDelayMs ) ).then( load )
			)
		);

	let LazyCropOverlayInner = makeLazy();

	class CropOverlayBoundary extends Component<
		{ children: React.ReactNode; onError: () => void },
		{ failed: boolean }
	> {
		state = { failed: false };

		static getDerivedStateFromError() {
			return { failed: true };
		}

		componentDidCatch( error: Error ) {
			window.console?.error?.( error );
			LazyCropOverlayInner = makeLazy();
			this.props.onError();
		}

		render() {
			return this.state.failed ? null : this.props.children;
		}
	}

	return function LazyCropOverlay( {
		onLoadError,
		...props
	}: Omit< CropOverlayProps, 'onImageError' > & { onLoadError: () => void } ) {
		return (
			<CropOverlayBoundary onError={ onLoadError }>
				<Suspense fallback={ <LoadingSpinner /> }>
					<LazyCropOverlayInner { ...props } onImageError={ onLoadError } />
				</Suspense>
			</CropOverlayBoundary>
		);
	};
}

export const LazyCropOverlay = createLazyCropOverlay();
