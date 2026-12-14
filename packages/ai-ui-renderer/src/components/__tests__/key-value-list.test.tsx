import { render, screen } from '@testing-library/react';
import { INFORMATION_CATALOG_ID } from '../../capabilities';
import { INFORMATION_CATALOG, createInteractiveUiCatalog } from '../../utils/catalog';
import { createInteractiveUiRuntime } from '../../utils/runtime';
import { InteractiveUiSurface } from '../interactive-ui-surface';

it( 'renders labeled values through the shared catalog', () => {
	const runtime = createInteractiveUiRuntime( {
		catalogs: [ createInteractiveUiCatalog( INFORMATION_CATALOG ) ],
		onAction: async () => {},
		onError: ( error ) => {
			throw new Error( error.message );
		},
	} );
	try {
		runtime.processMessages(
			[
				{
					version: 'v1.0',
					createSurface: { surfaceId: 'facts', catalogId: INFORMATION_CATALOG_ID },
				},
				{
					version: 'v1.0',
					updateComponents: {
						surfaceId: 'facts',
						components: [
							{
								id: 'root',
								component: 'KeyValueList',
								weight: 1,
								items: [
									{ label: 'Current address', value: 'example.wordpress.com' },
									{ label: 'After activation', value: 'example.wpcomstaging.com' },
								],
							},
						],
					},
				},
			],
			'test'
		);
		const surface = runtime.getSurface( 'facts' );
		if ( ! surface ) {
			throw new Error( 'The labeled values surface was not created.' );
		}
		const { container } = render( <InteractiveUiSurface surface={ surface } /> );
		const list = container.querySelector( 'dl' );
		expect( list?.querySelectorAll( 'dt' ) ).toHaveLength( 2 );
		expect( screen.getByText( 'Current address' ).nextElementSibling ).toHaveTextContent(
			'example.wordpress.com'
		);
		expect( screen.getByText( 'After activation' ).nextElementSibling ).toHaveTextContent(
			'example.wpcomstaging.com'
		);
	} finally {
		runtime.dispose();
	}
} );
