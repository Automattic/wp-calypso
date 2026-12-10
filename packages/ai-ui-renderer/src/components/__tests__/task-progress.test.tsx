import { render, screen } from '@testing-library/react';
import { INFORMATION_CATALOG_ID } from '../../capabilities';
import { INFORMATION_CATALOG, createInteractiveUiCatalog } from '../../utils/catalog';
import { createInteractiveUiRuntime } from '../../utils/runtime';
import { InteractiveUiSurface } from '../interactive-ui-surface';

it.each( [
	{ value: undefined, expected: null },
	{ value: 0, expected: '0' },
	{ value: 100, expected: '100' },
] )( 'renders shared task progress with value $value', ( { value, expected } ) => {
	const runtime = createInteractiveUiRuntime( {
		catalogs: [ createInteractiveUiCatalog( INFORMATION_CATALOG ) ],
		onAction: async () => {
			throw new Error( 'No action is expected from a progress indicator.' );
		},
		onError: ( error ) => {
			throw new Error( error.message );
		},
	} );
	try {
		runtime.processMessages(
			[
				{
					version: 'v1.0',
					createSurface: { surfaceId: 'task', catalogId: INFORMATION_CATALOG_ID },
				},
				{
					version: 'v1.0',
					updateComponents: {
						surfaceId: 'task',
						components: [
							{
								id: 'root',
								component: 'TaskProgress',
								label: 'Activating hosting features',
								...( value === undefined ? {} : { value } ),
							},
						],
					},
				},
			],
			'test'
		);
		const surface = runtime.getSurface( 'task' );
		if ( ! surface ) {
			throw new Error( 'The progress surface was not created.' );
		}
		render( <InteractiveUiSurface surface={ surface } /> );
		const bar = screen.getByRole( 'progressbar', { name: 'Activating hosting features' } );
		expect( bar.getAttribute( 'aria-valuenow' ) ).toBe( expected );
	} finally {
		runtime.dispose();
	}
} );
