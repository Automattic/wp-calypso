import { createComponentImplementation, MarkdownContext } from '@a2ui/react';
import { ActionSchema, ComponentIdSchema } from '@a2ui/web_core/v1_0';
import { flushSync, useId, useRef, useState } from '@wordpress/element';
import { Button as WordPressButton, VisuallyHidden } from '@wordpress/ui';
import { z } from 'zod';
import { useInteractiveUiSurface, useModalTrigger } from '../contexts/surface';
import { ChecksSchema } from '../utils/schemas';
import type { KeyboardEvent, SyntheticEvent } from 'react';

const VARIANTS = { default: 'outline', primary: 'solid', borderless: 'minimal' } as const;

export const Button = createComponentImplementation(
	{
		name: 'Button',
		schema: z.object( {
			child: ComponentIdSchema,
			action: ActionSchema,
			variant: z.enum( [ 'default', 'primary', 'borderless' ] ).optional(),
			'@checks': ChecksSchema,
		} ),
	},
	( { props, buildChild } ) => {
		const descriptionId = useId();
		const pending = useRef( false );
		const [ isLoading, setIsLoading ] = useState( false );
		const openModal = useModalTrigger();
		const { disabled, showErrors } = useInteractiveUiSurface();
		const isInvalid = props.isValid === false;
		const canShowErrors = isInvalid && ! disabled;
		// Opening a modal changes nothing, so its trigger stays usable on a disabled surface.
		const isDisabled = isInvalid || isLoading || ( disabled && ! openModal );

		const runAction = async () => {
			if ( pending.current ) {
				return;
			}

			pending.current = true;
			setIsLoading( true );
			try {
				await props.action();
			} finally {
				pending.current = false;
				setIsLoading( false );
			}
		};

		// Shows the surface's errors and moves to the first one, skipping fields on hidden tabs.
		const showFirstError = ( event: SyntheticEvent< HTMLElement > ) => {
			const container = event.currentTarget.closest( '.ai-ui-renderer' );

			flushSync( () => showErrors?.() );

			Array.from( container?.querySelectorAll< HTMLElement >( '[aria-invalid="true"]' ) ?? [] )
				.find( ( field ) => ! field.closest( '[hidden]' ) )
				?.focus();
		};

		// Like a native button, Enter acts on keydown and Space on keyup, so Space's keyup can't
		// toggle the check box or radio it focuses.
		const showFirstErrorOnKey = ( key: string ) => ( event: KeyboardEvent< HTMLElement > ) => {
			if ( event.key === key ) {
				event.preventDefault();
				showFirstError( event );
			}
		};

		return (
			<>
				<WordPressButton
					className="ai-ui-renderer__button"
					variant={ VARIANTS[ props.variant ?? 'default' ] }
					disabled={ isDisabled }
					loading={ isLoading }
					aria-busy={ isLoading || undefined }
					focusableWhenDisabled
					// Disabled buttons suppress activation, so validation runs during capture.
					onClickCapture={ canShowErrors ? showFirstError : undefined }
					onKeyDownCapture={ canShowErrors ? showFirstErrorOnKey( 'Enter' ) : undefined }
					onKeyUpCapture={ canShowErrors ? showFirstErrorOnKey( ' ' ) : undefined }
					aria-describedby={ isInvalid ? descriptionId : undefined }
					onClick={ ( event ) => ( openModal ? openModal( event.currentTarget ) : runAction() ) }
				>
					<MarkdownContext.Provider value={ undefined }>
						{ buildChild( props.child ) }
					</MarkdownContext.Provider>
				</WordPressButton>
				{ isInvalid && (
					<VisuallyHidden id={ descriptionId }>
						{ props.validationErrors?.join( ' ' ) }
					</VisuallyHidden>
				) }
			</>
		);
	}
);
