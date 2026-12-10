/* eslint-disable import/order */
import { type MockedFunction, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// Mock dependencies - MUST be before imports that use them
vi.mock( '@automattic/agenttic-ui', () => ( {
	cn: ( ...args: any[] ) => {
		return args
			.map( ( arg ) => {
				if ( typeof arg === 'string' ) {
					return arg;
				}
				if ( typeof arg === 'object' && arg !== null ) {
					return Object.keys( arg )
						.filter( ( key ) => arg[ key ] )
						.join( ' ' );
				}
				return '';
			} )
			.filter( Boolean )
			.join( ' ' );
	},
} ) );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: vi.fn(),
	useSelect: vi.fn(),
} ) );

vi.mock( '@wordpress/components', async () => {
	const { useState } = await import( 'react' );
	const MockButton = ( {
		children,
		text,
		icon,
		label,
		variant,
		isBusy,
		isPressed,
		showTooltip,
		accessibleWhenDisabled,
		disabled,
		description,
		...props
	}: any ) => {
		// Mirrors @wordpress/components: accessibleWhenDisabled keeps the button
		// focusable and clickable, marking it only with aria-disabled. An explicit
		// aria-label wins over label, and description becomes aria-describedby.
		const name = props[ 'aria-label' ] || label;
		const descriptionId = description ? `${ name.replace( /\W+/g, '-' ) }-description` : undefined;
		return (
			<>
				<button
					{ ...props }
					aria-label={ name }
					aria-describedby={ descriptionId }
					aria-pressed={ isPressed }
					disabled={ accessibleWhenDisabled ? undefined : disabled }
					aria-disabled={ accessibleWhenDisabled && disabled ? true : undefined }
				>
					{ children || text }
				</button>
				{ description && <span id={ descriptionId }>{ description }</span> }
			</>
		);
	};

	return {
		Button: MockButton,
		DropdownMenu: ( {
			label,
			controls = [],
			toggleProps = {},
			menuProps = {},
		}: {
			label?: string;
			controls?: Array< { title: string; isDisabled?: boolean; onClick?: () => void } >;
			toggleProps?: Record< string, unknown > & { disabled?: boolean };
			menuProps?: Record< string, unknown > & { 'aria-label'?: string };
		} ) => {
			const [ isOpen, setIsOpen ] = useState( false );
			const { disabled, ...restToggleProps } = toggleProps;
			return (
				<div>
					<MockButton
						{ ...restToggleProps }
						label={ label }
						disabled={ disabled }
						aria-haspopup="true"
						aria-expanded={ isOpen }
						onClick={ () => {
							if ( disabled ) {
								return;
							}
							setIsOpen( ( open ) => ! open );
						} }
					/>
					{ isOpen && (
						<div role="menu" aria-label={ menuProps[ 'aria-label' ] || label }>
							{ controls.map( ( control ) => (
								<button
									key={ control.title }
									role="menuitem"
									disabled={ control.isDisabled }
									onClick={ () => {
										setIsOpen( false );
										control.onClick?.();
									} }
								>
									{ control.title }
								</button>
							) ) }
						</div>
					) }
				</div>
			);
		},
		Icon: ( { icon }: any ) => <span>{ icon }</span>,
	};
} );

vi.mock( '@wordpress/i18n', () => ( {
	__: ( text: string ) => text,
	sprintf: ( format: string, ...args: any[] ) => {
		let result = format;
		args.forEach( ( arg ) => {
			result = result.replace( /%s|%d|%\d\$s|%\d\$d/, String( arg ) );
		} );
		return result;
	},
} ) );

vi.mock( '@wordpress/compose', () => ( {
	useKeyboardShortcut: vi.fn(),
} ) );

vi.mock( '@wordpress/keycodes', () => ( {
	isAppleOS: vi.fn( () => true ),
} ) );

vi.mock( '../../utils/tracking', () => ( {
	trackImageStudioToolClick: vi.fn(),
} ) );

vi.mock( '../../store', () => ( {
	store: 'image-studio',
	ImageStudioEntryPoint: {
		MediaLibrary: 'media_library',
		EditorBlock: 'editor_block',
		EditorSidebar: 'editor_sidebar',
		JetpackExternalMediaBlock: 'jetpack_external_media_block',
		JetpackExternalMediaFeaturedImage: 'jetpack_external_media_featured_image',
		JetpackAIFeaturedImage: 'jetpack_ai_featured_image',
	},
} ) );

// Import after mocks
import { useDispatch, useSelect } from '@wordpress/data';
import { ImageStudioEntryPoint } from '../../store';
import { ImageStudioMode, ToolbarOption } from '../../types';
import { trackImageStudioToolClick } from '../../utils/tracking';
import { Header } from './index';

const mockUseDispatch = useDispatch as MockedFunction< typeof useDispatch >;
const mockUseSelect = useSelect as MockedFunction< typeof useSelect >;
const mockTrackImageStudioToolClick = trackImageStudioToolClick as MockedFunction<
	typeof trackImageStudioToolClick
>;

describe( 'Header', () => {
	const defaultProps = {
		mode: ImageStudioMode.Edit,
		onClose: vi.fn(),
		setActiveToolbarOption: vi.fn(),
		activeToolbarOption: null,
		config: {
			imageData: {
				filename: 'test-image.jpg',
			},
		},
	};

	const mockSetAnnotationMode = vi.fn();

	beforeEach( () => {
		vi.clearAllMocks();

		mockUseDispatch.mockReturnValue( {
			setAnnotationMode: mockSetAnnotationMode,
		} as any );

		mockUseSelect.mockImplementation( ( selector: any ) => {
			const result = selector( () => ( {
				getImageStudioAiProcessing: () => false,
				getHasUpdatedMetadata: () => false,
				getIsAnnotationMode: () => false,
				getDraftIds: () => [],
				getHasUnsavedChanges: () => false,
				getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
			} ) );
			return result;
		} );
	} );

	describe( 'Rendering', () => {
		it( 'renders header with title in Generate mode', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Generate } /> );

			expect( screen.getByText( 'Jetpack Image Editor' ) ).toBeInTheDocument();
		} );

		describe( 'navigation pill', () => {
			const originalPagenow = ( window as any ).pagenow;

			afterEach( () => {
				( window as any ).pagenow = originalPagenow;
			} );

			it( 'renders in Edit mode with filename on the uploads page', () => {
				( window as any ).pagenow = 'upload';

				render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

				expect( screen.getByText( 'test-image.jpg' ) ).toBeInTheDocument();
			} );

			it( 'does not render when filename is missing', () => {
				( window as any ).pagenow = 'upload';

				const propsWithoutFilename = {
					...defaultProps,
					config: {},
				};

				render( <Header { ...propsWithoutFilename } mode={ ImageStudioMode.Edit } /> );

				expect( screen.queryByText( 'test-image.jpg' ) ).not.toBeInTheDocument();
			} );

			it( 'does not render when not on the uploads page', () => {
				( window as any ).pagenow = 'post';

				render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

				expect( screen.queryByText( 'test-image.jpg' ) ).not.toBeInTheDocument();
			} );
		} );

		it( 'renders toolbar in Edit mode', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByLabelText( 'Select an area of the image to edit' ) ).toBeInTheDocument();
			expect(
				screen.getByLabelText( 'View or edit information about the image' )
			).toBeInTheDocument();
		} );

		it( 'does not render toolbar in Generate mode', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Generate } /> );

			expect(
				screen.queryByLabelText( 'Select an area of the image to edit' )
			).not.toBeInTheDocument();
		} );

		it( 'renders close button', () => {
			render( <Header { ...defaultProps } /> );

			expect( screen.getByLabelText( 'Close image editor' ) ).toBeInTheDocument();
		} );

		it( 'renders custom left content when provided', () => {
			const customContent = <div>Custom Content</div>;
			render( <Header { ...defaultProps } leftContent={ customContent } /> );

			expect( screen.getByText( 'Custom Content' ) ).toBeInTheDocument();
		} );
	} );

	describe( 'Save Button', () => {
		it( 'renders save button with default text for Media Library entry point', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByRole( 'button', { name: /Save/i } ) ).toHaveTextContent( 'Save' );
		} );

		it( 'renders save button with "Save & Apply" text for Editor entry points', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.EditorBlock,
				} ) );
				return result;
			} );

			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByRole( 'button', { name: /Save and apply/i } ) ).toHaveTextContent(
				'Save & Apply'
			);
		} );

		it( 'renders save button with "Save & Apply" text for the JetpackAIFeaturedImage entry point', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.JetpackAIFeaturedImage,
				} ) );
				return result;
			} );

			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByRole( 'button', { name: /Save and apply/i } ) ).toHaveTextContent(
				'Save & Apply'
			);
		} );

		it( 'shows "Saving…" text when isSaving is true', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } isSaving /> );

			expect( screen.getByRole( 'button', { name: /Save/i } ) ).toHaveTextContent( 'Saving…' );
		} );

		it( 'disables save button when not saveable', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } isSaveable={ false } /> );

			expect( screen.getByRole( 'button', { name: /Save/i } ) ).toBeDisabled();
		} );

		it( 'disables save button when saving', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } isSaving /> );

			expect( screen.getByRole( 'button', { name: /Save/i } ) ).toBeDisabled();
		} );

		it( 'calls onSave when save button is clicked', async () => {
			const onSave = vi.fn();
			const user = userEvent.setup();

			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } onSave={ onSave } /> );

			await user.click( screen.getByRole( 'button', { name: /Save displayed/i } ) );

			expect( onSave ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'Toolbar Interactions', () => {
		it( 'toggles Annotate toolbar option when Select button is clicked', async () => {
			const setActiveToolbarOption = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					setActiveToolbarOption={ setActiveToolbarOption }
				/>
			);

			await user.click( screen.getByLabelText( 'Select an area of the image to edit' ) );

			expect( setActiveToolbarOption ).toHaveBeenCalledWith( ToolbarOption.Annotate );
			expect( mockSetAnnotationMode ).toHaveBeenCalledWith( true );
			expect( mockTrackImageStudioToolClick ).toHaveBeenCalledWith( 'annotate' );
		} );

		it( 'deactivates Annotate when clicked again', async () => {
			const setActiveToolbarOption = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					activeToolbarOption={ ToolbarOption.Annotate }
					setActiveToolbarOption={ setActiveToolbarOption }
				/>
			);

			await user.click( screen.getByLabelText( 'Select an area of the image to edit' ) );

			expect( setActiveToolbarOption ).toHaveBeenCalledWith( null );
			expect( mockSetAnnotationMode ).toHaveBeenCalledWith( false );
		} );

		it( 'toggles AltText toolbar option when Image Info button is clicked', async () => {
			const setActiveToolbarOption = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					setActiveToolbarOption={ setActiveToolbarOption }
				/>
			);

			await user.click( screen.getByLabelText( 'View or edit information about the image' ) );

			expect( setActiveToolbarOption ).toHaveBeenCalledWith( ToolbarOption.AltText );
			expect( mockSetAnnotationMode ).toHaveBeenCalledWith( false );
			expect( mockTrackImageStudioToolClick ).toHaveBeenCalledWith( 'alt_text', 'open' );
		} );

		it( 'tracks close event when AltText is toggled off', async () => {
			const setActiveToolbarOption = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					activeToolbarOption={ ToolbarOption.AltText }
					setActiveToolbarOption={ setActiveToolbarOption }
				/>
			);

			await user.click( screen.getByLabelText( 'View or edit information about the image' ) );

			expect( mockTrackImageStudioToolClick ).toHaveBeenCalledWith( 'alt_text', 'close' );
		} );

		it( 'disables toolbar buttons when AI is processing', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => true,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByLabelText( 'Select an area of the image to edit' ) ).toBeDisabled();
			expect( screen.getByLabelText( 'View or edit information about the image' ) ).toBeDisabled();
			expect( screen.getByRole( 'button', { name: 'Rotate & flip' } ) ).toBeDisabled();
			expect( screen.getByLabelText( 'Crop' ) ).toHaveAttribute( 'aria-disabled', 'true' );
		} );

		it.each( [
			[ 'Rotate left', 'rotate_left', { type: 'rotate', direction: 'left' } ],
			[ 'Rotate right', 'rotate_right', { type: 'rotate', direction: 'right' } ],
			[ 'Flip horizontally', 'flip_horizontal', { type: 'flip', axis: 'horizontal' } ],
			[ 'Flip vertically', 'flip_vertical', { type: 'flip', axis: 'vertical' } ],
		] )( 'applies %s and tracks the click', async ( label, toolName, transform ) => {
			const onTransform = vi.fn();
			const user = userEvent.setup();

			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } onTransform={ onTransform } />
			);

			await user.click( screen.getByRole( 'button', { name: 'Rotate & flip' } ) );
			await user.click( screen.getByRole( 'menuitem', { name: label } ) );

			expect( onTransform ).toHaveBeenCalledWith( transform );
			expect( mockTrackImageStudioToolClick ).toHaveBeenCalledWith( toolName );
		} );

		it( 'disables rotate and flip with an explanation when the format cannot be edited', () => {
			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } isTransformSupported={ false } />
			);

			const button = screen.getByRole( 'button', { name: 'Rotate & flip' } );
			expect( button ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( button ).toHaveAccessibleDescription(
				"This image format can't be rotated or flipped."
			);
		} );

		it( 'disables crop with an explanation when the format cannot be edited', () => {
			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } isTransformSupported={ false } />
			);

			const button = screen.getByRole( 'button', { name: 'Crop' } );
			expect( button ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( button ).toHaveAccessibleDescription( "This image format can't be cropped." );
		} );

		it( 'disables rotate and flip while saving', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } isSaving /> );

			expect( screen.getByRole( 'button', { name: 'Rotate & flip' } ) ).toBeDisabled();
		} );

		it( 'disables rotate and flip in annotation mode', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => true,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					activeToolbarOption={ ToolbarOption.Annotate }
				/>
			);

			expect( screen.getByRole( 'button', { name: 'Rotate & flip' } ) ).toBeDisabled();
		} );

		it( 'enters crop mode and leaves annotation mode when Crop is clicked', async () => {
			const setActiveToolbarOption = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					activeToolbarOption={ ToolbarOption.Annotate }
					setActiveToolbarOption={ setActiveToolbarOption }
				/>
			);

			await user.click( screen.getByLabelText( 'Crop' ) );

			expect( setActiveToolbarOption ).toHaveBeenCalledWith( ToolbarOption.Crop );
			expect( mockSetAnnotationMode ).toHaveBeenCalledWith( false );
			expect( mockTrackImageStudioToolClick ).toHaveBeenCalledWith( 'crop', 'open' );
		} );

		it( 'leaves crop mode when Crop is clicked again', async () => {
			const setActiveToolbarOption = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					activeToolbarOption={ ToolbarOption.Crop }
					setActiveToolbarOption={ setActiveToolbarOption }
				/>
			);

			const cropButton = screen.getByLabelText( 'Crop' );
			expect( cropButton ).toHaveAttribute( 'aria-pressed', 'true' );
			expect( screen.getByRole( 'button', { name: 'Rotate & flip' } ) ).toBeDisabled();

			await user.click( cropButton );

			expect( setActiveToolbarOption ).toHaveBeenCalledWith( null );
			expect( mockTrackImageStudioToolClick ).toHaveBeenCalledWith( 'crop', 'close' );
		} );

		it( 'shows pressed state for active toolbar option', () => {
			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					activeToolbarOption={ ToolbarOption.Annotate }
				/>
			);

			const annotateButton = screen.getByLabelText( 'Select an area of the image to edit' );
			expect( annotateButton ).toHaveAttribute( 'aria-pressed', 'true' );
		} );
	} );

	describe( 'Annotation Mode', () => {
		it( 'renders undo/redo buttons in annotation mode', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => true,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByLabelText( /Undo/ ) ).toBeInTheDocument();
			expect( screen.getByLabelText( /Redo/ ) ).toBeInTheDocument();
		} );

		it( 'does not render undo/redo buttons when not in annotation mode', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			expect( screen.queryByLabelText( /Undo/ ) ).not.toBeInTheDocument();
			expect( screen.queryByLabelText( /Redo/ ) ).not.toBeInTheDocument();
		} );

		it( 'calls onAnnotationUndo when undo button is clicked', async () => {
			const onAnnotationUndo = vi.fn();
			const user = userEvent.setup();

			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => true,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					onAnnotationUndo={ onAnnotationUndo }
					hasPendingAnnotations
				/>
			);

			await user.click( screen.getByLabelText( /Undo/ ) );

			expect( onAnnotationUndo ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'disables undo button when no pending annotations', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => true,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } hasPendingAnnotations={ false } />
			);

			expect( screen.getByLabelText( /Undo/ ) ).toBeDisabled();
		} );

		it( 'calls onAnnotationRedo when redo button is clicked', async () => {
			const onAnnotationRedo = vi.fn();
			const user = userEvent.setup();

			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => true,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					onAnnotationRedo={ onAnnotationRedo }
					hasUndoneAnnotations
				/>
			);

			await user.click( screen.getByLabelText( /Redo/ ) );

			expect( onAnnotationRedo ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'disables redo button when no undone annotations', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => true,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } hasUndoneAnnotations={ false } />
			);

			expect( screen.getByLabelText( /Redo/ ) ).toBeDisabled();
		} );
	} );

	describe( 'Navigation', () => {
		const originalPagenow = ( window as any ).pagenow;

		beforeEach( () => {
			( window as any ).pagenow = 'upload';
		} );

		afterEach( () => {
			( window as any ).pagenow = originalPagenow;
		} );

		it( 'calls onNavigatePrevious when previous button is clicked', async () => {
			const onNavigatePrevious = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					onNavigatePrevious={ onNavigatePrevious }
					hasPreviousImage
				/>
			);

			await user.click( screen.getByLabelText( /Previous image/ ) );

			expect( onNavigatePrevious ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'calls onNavigateNext when next button is clicked', async () => {
			const onNavigateNext = vi.fn();
			const user = userEvent.setup();

			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					onNavigateNext={ onNavigateNext }
					hasNextImage
				/>
			);

			await user.click( screen.getByLabelText( /Next image/ ) );

			expect( onNavigateNext ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'disables previous button when no previous image', () => {
			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } hasPreviousImage={ false } />
			);

			expect( screen.getByLabelText( /Previous image/ ) ).toBeDisabled();
		} );

		it( 'disables next button when no next image', () => {
			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } hasNextImage={ false } /> );

			expect( screen.getByLabelText( /Next image/ ) ).toBeDisabled();
		} );

		it( 'disables navigation when saving', () => {
			render(
				<Header
					{ ...defaultProps }
					mode={ ImageStudioMode.Edit }
					isSaving
					hasPreviousImage
					hasNextImage
				/>
			);

			expect( screen.getByLabelText( /Previous image/ ) ).toBeDisabled();
			expect( screen.getByLabelText( /Next image/ ) ).toBeDisabled();
		} );

		it( 'disables navigation when there are drafts', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [ '123' ],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } hasPreviousImage hasNextImage />
			);

			expect( screen.getByText( 'test-image.jpg' ) ).toBeInTheDocument();
			expect( screen.getByLabelText( /Previous image/ ) ).toBeDisabled();
			expect( screen.getByLabelText( /Next image/ ) ).toBeDisabled();
		} );

		it( 'disables navigation when metadata has been updated', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => true,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } hasPreviousImage hasNextImage />
			);

			expect( screen.getByText( 'test-image.jpg' ) ).toBeInTheDocument();
			expect( screen.getByLabelText( /Previous image/ ) ).toBeDisabled();
			expect( screen.getByLabelText( /Next image/ ) ).toBeDisabled();
		} );

		it( 'disables navigation when AI is processing', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => true,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render(
				<Header { ...defaultProps } mode={ ImageStudioMode.Edit } hasPreviousImage hasNextImage />
			);

			expect( screen.getByLabelText( /Previous image/ ) ).toBeDisabled();
			expect( screen.getByLabelText( /Next image/ ) ).toBeDisabled();
		} );
	} );

	describe( 'Classic Media Editor', () => {
		it( 'renders Media Library button when classic editor URL is provided', () => {
			const propsWithAttachmentId = {
				...defaultProps,
				config: {
					...defaultProps.config,
					attachmentId: 123,
				},
				onClassicMediaEditorNavigation: vi.fn(),
			};

			render( <Header { ...propsWithAttachmentId } mode={ ImageStudioMode.Edit } /> );

			expect(
				screen.getByLabelText(
					'Edit this image in the WordPress Media Library (opens in a new tab)'
				)
			).toBeInTheDocument();
		} );

		it( 'does not render Media Library button without attachment ID', () => {
			const propsWithoutAttachmentId = {
				...defaultProps,
				onClassicMediaEditorNavigation: vi.fn(),
			};

			render( <Header { ...propsWithoutAttachmentId } mode={ ImageStudioMode.Edit } /> );

			expect(
				screen.queryByLabelText(
					'Edit this image in the WordPress Media Library (opens in a new tab)'
				)
			).not.toBeInTheDocument();
		} );

		it( 'calls onClassicMediaEditorNavigation when Media Library button is clicked', async () => {
			const onClassicMediaEditorNavigation = vi.fn().mockResolvedValue( undefined );
			const user = userEvent.setup();

			const propsWithAttachmentId = {
				...defaultProps,
				config: {
					...defaultProps.config,
					attachmentId: 123,
				},
				onClassicMediaEditorNavigation,
			};

			render( <Header { ...propsWithAttachmentId } mode={ ImageStudioMode.Edit } /> );

			await user.click(
				screen.getByLabelText(
					'Edit this image in the WordPress Media Library (opens in a new tab)'
				)
			);

			expect( onClassicMediaEditorNavigation ).toHaveBeenCalledWith(
				'post.php?post=123&action=edit'
			);
			expect( mockTrackImageStudioToolClick ).toHaveBeenCalledWith( 'media_library' );
		} );

		const mockStore = ( overrides: Record< string, unknown > ) => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => false,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
					...overrides,
				} ) );
				return result;
			} );
		};

		const propsWithAttachment = {
			...defaultProps,
			config: {
				...defaultProps.config,
				attachmentId: 123,
			},
			onClassicMediaEditorNavigation: vi.fn(),
		};

		const disabledLabel = 'Save or discard your changes to edit in the WordPress Media Library';

		it( 'disables Media Library button while there are unsaved changes', () => {
			mockStore( { getHasUnsavedChanges: () => true } );

			render( <Header { ...propsWithAttachment } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByLabelText( disabledLabel ) ).toHaveAttribute( 'aria-disabled', 'true' );
		} );

		it( 'keeps Media Library button enabled when drafts exist but the current image is saved', () => {
			mockStore( { getDraftIds: () => [ '123' ], getHasUnsavedChanges: () => false } );

			render( <Header { ...propsWithAttachment } mode={ ImageStudioMode.Edit } /> );

			expect(
				screen.getByLabelText(
					'Edit this image in the WordPress Media Library (opens in a new tab)'
				)
			).not.toHaveAttribute( 'aria-disabled' );
		} );

		it( 'disables Media Library button while saving', () => {
			render( <Header { ...propsWithAttachment } mode={ ImageStudioMode.Edit } isSaving /> );

			expect( screen.getByLabelText( disabledLabel ) ).toHaveAttribute( 'aria-disabled', 'true' );
		} );

		it( 'disables Media Library button while AI is processing', () => {
			mockStore( { getImageStudioAiProcessing: () => true } );

			render( <Header { ...propsWithAttachment } mode={ ImageStudioMode.Edit } /> );

			expect( screen.getByLabelText( disabledLabel ) ).toHaveAttribute( 'aria-disabled', 'true' );
		} );

		it( 'does not navigate when the disabled Media Library button is activated', async () => {
			const user = userEvent.setup();
			mockStore( { getHasUnsavedChanges: () => true } );

			render( <Header { ...propsWithAttachment } mode={ ImageStudioMode.Edit } /> );

			await user.click( screen.getByLabelText( disabledLabel ) );

			expect( propsWithAttachment.onClassicMediaEditorNavigation ).not.toHaveBeenCalled();
			expect( mockTrackImageStudioToolClick ).not.toHaveBeenCalledWith( 'media_library' );
		} );
	} );

	describe( 'Close Button', () => {
		it( 'calls onClose when close button is clicked', async () => {
			const onClose = vi.fn();
			const user = userEvent.setup();

			render( <Header { ...defaultProps } onClose={ onClose } /> );

			await user.click( screen.getByLabelText( 'Close image editor' ) );

			expect( onClose ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'disables close button when saving', () => {
			render( <Header { ...defaultProps } isSaving /> );

			expect( screen.getByLabelText( 'Close image editor' ) ).toBeDisabled();
		} );
	} );

	describe( 'Metadata Updates', () => {
		it( 'shows special styling for AltText button when metadata is updated', () => {
			mockUseSelect.mockImplementation( ( selector: any ) => {
				const result = selector( () => ( {
					getImageStudioAiProcessing: () => false,
					getHasUpdatedMetadata: () => true,
					getIsAnnotationMode: () => false,
					getDraftIds: () => [],
					getHasUnsavedChanges: () => false,
					getEntryPoint: () => ImageStudioEntryPoint.MediaLibrary,
				} ) );
				return result;
			} );

			render( <Header { ...defaultProps } mode={ ImageStudioMode.Edit } /> );

			const altTextButton = screen.getByLabelText( 'View or edit information about the image' );
			expect( altTextButton ).toHaveClass( 'image-studio-toolbar-alt-button' );
		} );
	} );
} );
