import {
	Component,
	type ComponentType,
	lazy,
	Suspense,
	useEffect,
	useRef,
} from '@wordpress/element';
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
		onCancel,
		...props
	}: Omit< CropOverlayProps, 'onImageError' > & { onLoadError: () => void } ) {
		const rootRef = useRef< HTMLDivElement >( null );

		// Escape also closes the modal or opens the unsaved-changes prompt from a document
		// capture listener. Capturing on window runs first, so Escape only leaves crop mode.
		// Mounted here, not in the chunk, so Escape works while the chunk loads.
		useEffect( () => {
			const handleKeyDown = ( event: KeyboardEvent ) => {
				if ( event.key !== 'Escape' || event.defaultPrevented || event.isComposing ) {
					return;
				}
				// A dialog opened over Image Studio (e.g. the unsaved-changes prompt) handles its own Escape.
				const targetModal =
					event.target instanceof Element
						? event.target.closest( '.components-modal__screen-overlay' )
						: null;
				if ( targetModal && ! targetModal.contains( rootRef.current ) ) {
					return;
				}
				// Popovers (e.g. dropdown menus, the chat's Radix style picker) close themselves on Escape.
				if (
					event.target instanceof Element &&
					event.target.closest( '.components-popover, [data-radix-popper-content-wrapper]' )
				) {
					return;
				}
				event.preventDefault();
				event.stopImmediatePropagation();
				onCancel();
			};
			window.addEventListener( 'keydown', handleKeyDown, true );
			return () => window.removeEventListener( 'keydown', handleKeyDown, true );
		}, [ onCancel ] );

		return (
			<div ref={ rootRef }>
				<CropOverlayBoundary onError={ onLoadError }>
					<Suspense fallback={ <LoadingSpinner /> }>
						<LazyCropOverlayInner { ...props } onCancel={ onCancel } onImageError={ onLoadError } />
					</Suspense>
				</CropOverlayBoundary>
			</div>
		);
	};
}

export const LazyCropOverlay = createLazyCropOverlay();
