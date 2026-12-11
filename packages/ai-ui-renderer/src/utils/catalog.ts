import { Catalog, SpecVersion } from '@a2ui/web_core';
import {
	BASIC_FUNCTIONS as A2UI_BASIC_FUNCTIONS,
	V10_VALIDATION_FUNCTION_IMPLEMENTATIONS,
} from '@a2ui/web_core/v1_0';
import { lazy } from '@wordpress/element';
import { z } from 'zod';
import { assertInteractiveUiCatalogDefinition, BASIC_CATALOG_ID } from '../capabilities';
import { AudioPlayer } from '../components/audio-player';
import { Button } from '../components/button';
import { Card } from '../components/card';
import { CheckBox } from '../components/check-box';
import { ChoicePicker } from '../components/choice-picker';
import { Column } from '../components/column';
import { DateTimeInput } from '../components/date-time-input';
import { Divider } from '../components/divider';
import { Icon } from '../components/icon';
import { Image } from '../components/image';
import { KeyValueList } from '../components/key-value-list';
import { Grid, Stack } from '../components/layout';
import { List } from '../components/list';
import { Modal } from '../components/modal';
import { Row } from '../components/row';
import { Slider } from '../components/slider';
import { Tabs } from '../components/tabs';
import { TaskProgress } from '../components/task-progress';
import { Text } from '../components/text';
import { TextField } from '../components/text-field';
import { Video } from '../components/video';
import { CHARTS_CATALOG_DOCUMENT } from './charts-catalog';
import { toComponentImplementation, toFunctionImplementation } from './definitions';
import { INFORMATION_CATALOG_DOCUMENT } from './information-catalog';
import { LAYOUT_CATALOG_DOCUMENT } from './layout-catalog';
import type { InteractiveUiCatalogDefinition } from './definitions';
import type { ReactComponentImplementation } from '@a2ui/react';
import type { FunctionImplementation } from '@a2ui/web_core';
import type { ComponentType } from 'react';

// The basic components define their own schemas: values take a literal or a data binding, never a
// function call, and only the variants they render.
const BASIC_COMPONENTS: readonly ReactComponentImplementation[] = [
	Text,
	TextField,
	Button,
	Column,
	Image,
	Icon,
	Row,
	List,
	Card,
	Divider,
	CheckBox,
	ChoicePicker,
	DateTimeInput,
	Video,
	AudioPlayer,
	Tabs,
	Modal,
	Slider,
];

const VALIDATION_FUNCTION_NAMES = new Set(
	V10_VALIDATION_FUNCTION_IMPLEMENTATIONS.map( ( { name } ) => name )
);

// A2UI wraps the arguments of `length` and `numeric` in a rule that needs a `min` or `max`,
// which this keeps.
function withOptionalValue( schema: z.ZodTypeAny ): z.ZodTypeAny {
	if ( schema instanceof z.ZodEffects ) {
		return new z.ZodEffects( { ...schema._def, schema: withOptionalValue( schema.innerType() ) } );
	}

	return schema instanceof z.ZodObject
		? schema.extend( { value: schema.shape.value.optional() } )
		: schema;
}

// A2UI's validation functions return English messages, which would replace a check's own
// `message`, so these return only whether the value is valid; a check without a `message` shows
// A2UI's generic one. They also take a missing `value`, such as an unset path, as empty, where
// A2UI's argument schema would reject the call.
const BASIC_FUNCTIONS: readonly FunctionImplementation[] = A2UI_BASIC_FUNCTIONS.map(
	( implementation ) => {
		if ( ! VALIDATION_FUNCTION_NAMES.has( implementation.name ) ) {
			return implementation;
		}

		return {
			...implementation,
			schema: withOptionalValue( implementation.schema ),
			execute: ( ...args ) => ( {
				valid: ( implementation.execute( ...args ) as { valid: boolean } ).valid,
			} ),
		};
	}
);

export type InteractiveUiCatalog = Catalog< ReactComponentImplementation >;

export const LAYOUT_CATALOG: InteractiveUiCatalogDefinition = {
	catalog: LAYOUT_CATALOG_DOCUMENT,
	components: { Grid, Stack },
};

export const INFORMATION_CATALOG: InteractiveUiCatalogDefinition = {
	catalog: INFORMATION_CATALOG_DOCUMENT,
	agentComposable: false,
	components: { KeyValueList, TaskProgress },
};

const CHART_RETRY_DELAY_MS = 500;

// The chart library is large, so the charts load in one chunk when a surface first shows one.
// `lazy()` caches a failed import, so it retries once, after a pause, before falling back.
function lazyChart< Props extends object >( load: () => Promise< ComponentType< Props > > ) {
	const loadModule = () => load().then( ( component ) => ( { default: component } ) );

	return lazy( () =>
		loadModule().catch( () =>
			new Promise( ( resolve ) => setTimeout( resolve, CHART_RETRY_DELAY_MS ) ).then( loadModule )
		)
	);
}

/** The charts catalog, for `createInteractiveUiCatalog()`: its document and its components. */
export const CHARTS_CATALOG: InteractiveUiCatalogDefinition = {
	catalog: CHARTS_CATALOG_DOCUMENT,
	components: {
		LineChart: lazyChart( () =>
			import( /* webpackChunkName: "ai-ui-renderer-charts" */ '../components/line-chart' ).then(
				( module ) => module.LineChart
			)
		),
		BarChart: lazyChart( () =>
			import( /* webpackChunkName: "ai-ui-renderer-charts" */ '../components/bar-chart' ).then(
				( module ) => module.BarChart
			)
		),
		PieChart: lazyChart( () =>
			import( /* webpackChunkName: "ai-ui-renderer-charts" */ '../components/pie-chart' ).then(
				( module ) => module.PieChart
			)
		),
	},
};

/**
 * Builds A2UI's Basic catalog, or a definition's catalog: the basic components and functions plus
 * its own, which replace basic ones of the same name. Throws when the definition fails
 * `assertInteractiveUiCatalogDefinition()`, or its document isn't a valid A2UI catalog.
 */
export function createInteractiveUiCatalog(
	definition?: InteractiveUiCatalogDefinition
): InteractiveUiCatalog {
	if ( ! definition ) {
		return new Catalog(
			BASIC_CATALOG_ID,
			SpecVersion.V1_0,
			[ ...BASIC_COMPONENTS ],
			[ ...BASIC_FUNCTIONS ]
		);
	}

	assertInteractiveUiCatalogDefinition( definition );

	const { catalog, components = {}, functions = {} } = definition;
	const apis = Catalog.fromJson( catalog, SpecVersion.V1_0 );

	return new Catalog(
		catalog.catalogId,
		SpecVersion.V1_0,
		[
			...BASIC_COMPONENTS,
			...[ ...apis.components.values() ].map( ( api ) =>
				toComponentImplementation( api, components[ api.name ] )
			),
		],
		[
			...BASIC_FUNCTIONS,
			...[ ...apis.functions.values() ].map( ( api ) =>
				toFunctionImplementation( api, functions[ api.name ] )
			),
		],
		{ instructions: catalog.instructions }
	);
}
