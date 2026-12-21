import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { EditLayout } from './index';

vi.mock( '@wordpress/i18n', () => ( {
	__: ( text: string ) => text,
} ) );

vi.mock( '../loading-spinner', () => ( {
	default: () => <span data-testid="canvas-spinner" />,
} ) );

describe( 'EditLayout', () => {
	const defaultProps = {
		image: <img src="https://example.com/image.png" alt="" />,
		imageUrl: 'https://example.com/image.png',
		isAiProcessing: false,
		isAiProcessed: false,
		isRenderedImageLoaded: true,
		attachmentId: 1,
		originalAttachmentId: 1,
	};

	it( 'does not show the canvas spinner once the image has loaded', () => {
		render( <EditLayout { ...defaultProps } /> );

		expect( screen.queryByTestId( 'canvas-spinner' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the canvas spinner, not the AI message, while a rotate or flip runs', () => {
		render( <EditLayout { ...defaultProps } isAiProcessing isTransforming /> );

		expect( screen.getByTestId( 'canvas-spinner' ) ).toBeInTheDocument();
		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Updating your image…' );
	} );

	it( 'keeps the AI message while the agent edits the image', () => {
		render( <EditLayout { ...defaultProps } isAiProcessing /> );

		expect( screen.queryByTestId( 'canvas-spinner' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'AI is currently editing your image. Please wait.'
		);
	} );

	it( 'announces a finished rotate or flip, not an AI edit', () => {
		const { rerender } = render( <EditLayout { ...defaultProps } isAiProcessing isTransforming /> );
		rerender(
			<EditLayout
				{ ...defaultProps }
				attachmentId={ 2 }
				isAiProcessed
				isCurrentAttachmentTransformed
			/>
		);

		expect( screen.getByRole( 'status' ) ).toHaveTextContent( 'Your image has been updated.' );
	} );

	it( 'does not announce an update when a rotate or flip on a rotated image fails', () => {
		const transformedProps = {
			...defaultProps,
			attachmentId: 2,
			isAiProcessed: true,
			isCurrentAttachmentTransformed: true,
		};
		const { rerender } = render( <EditLayout { ...transformedProps } /> );
		rerender( <EditLayout { ...transformedProps } isAiProcessing isTransforming /> );
		rerender( <EditLayout { ...transformedProps } /> );

		expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
	} );

	it( 'does not re-announce the AI edit after a rotate or flip on it fails', () => {
		const { rerender } = render(
			<EditLayout { ...defaultProps } attachmentId={ 2 } isAiProcessing isTransforming />
		);
		rerender( <EditLayout { ...defaultProps } attachmentId={ 2 } isAiProcessed /> );

		expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
	} );

	it( 'does not announce AI edit completion when viewing the original image', () => {
		render( <EditLayout { ...defaultProps } isAiProcessed /> );

		expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
	} );

	it( 'announces AI edit completion for an AI-edited image', () => {
		render( <EditLayout { ...defaultProps } attachmentId={ 2 } isAiProcessed /> );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'AI has finished editing your image.'
		);
	} );
} );
