/**
 * Development only: a floating panel that shows Home (and the rest of the agency
 * dashboard) as a different agency: under review, new, quiet, earning, Pro,
 * rejected. It only changes what the dashboard reads; nothing is saved to the
 * account. Strings aren't translated on purpose, since this never ships.
 */
import {
	EARNINGS_SCENARIOS,
	isPrototypeControlsEnabled,
	PROTOTYPE_TIER_LABELS,
	readPrototypeControlsRecord,
	writePrototypeControlsRecord,
} from '@automattic/api-queries';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PROTOTYPE_CONTROLS_EVENT } from './use-prototype-overrides';
import type { AgencyTierId } from '@automattic/api-core';
import type {
	PrototypeOverrides,
	SignupAnswers,
	SignupGoal,
	SignupProduct,
	SignupService,
} from '@automattic/api-queries';
import type { PointerEvent as ReactPointerEvent } from 'react';
import './style.scss';

type PresetId =
	| 'real'
	| 'day-one'
	| 'call-booked'
	| 'call-done'
	| 'approved-new'
	| 'quiet'
	| 'few-sales'
	| 'earning'
	| 'pro'
	| 'pro-matching'
	| 'vip'
	| 'premier'
	| 'rejected'
	| 'custom';

const NEW: PrototypeOverrides = {
	daysSinceJoined: 0,
	tierId: 'emerging-partner',
	influencedRevenue: 0,
	partnerManager: false,
	directoryListing: false,
	call: 'none',
	earnings: 'none',
	// Every scenario shows a full feed, so the news row always reads as designed.
	news: 'sample',
};

const PRESETS: {
	id: Exclude< PresetId, 'custom' >;
	label: string;
	overrides: PrototypeOverrides;
	/** A just-signed-up agency: the welcome tour opens, as it does after signup. */
	opensTour?: boolean;
}[] = [
	{ id: 'real', label: 'Real account', overrides: {} },
	{
		id: 'day-one',
		label: 'Day 1, in review',
		overrides: { ...NEW, approvalStatus: 'pending' },
		opensTour: true,
	},
	{
		id: 'approved-new',
		label: 'Approved, week 1',
		overrides: { ...NEW, approvalStatus: 'approved', daysSinceJoined: 2 },
	},
	{
		id: 'call-booked',
		label: 'Approved, call booked',
		overrides: { ...NEW, approvalStatus: 'approved', daysSinceJoined: 2, call: 'booked' },
	},
	{
		id: 'call-done',
		label: 'Approved, after the call',
		overrides: { ...NEW, approvalStatus: 'approved', daysSinceJoined: 9, call: 'done' },
	},
	{
		id: 'quiet',
		label: '3 months, no sales',
		overrides: { ...NEW, approvalStatus: 'approved', daysSinceJoined: 90 },
	},
	{
		id: 'few-sales',
		label: 'First earnings',
		overrides: {
			...NEW,
			approvalStatus: 'approved',
			daysSinceJoined: 95,
			// This year: $120 referral spend + $75 own hosting + $440 from $44,000 store sales.
			influencedRevenue: 635,
			influencedRevenueSources: { referrals: 120, purchases: 75, storeSales: 44000 },
			earnings: 'few',
		},
	},
	{
		id: 'earning',
		label: 'Agency Partner',
		overrides: {
			...NEW,
			approvalStatus: 'approved',
			daysSinceJoined: 240,
			tierId: 'agency-partner',
			influencedRevenue: 3240,
			influencedRevenueSources: { referrals: 1100, purchases: 300, storeSales: 184000 },
			// Agency Partner opens the partner directory listing.
			directoryListing: true,
			earnings: 'partner',
		},
	},
	{
		id: 'pro',
		label: 'Pro',
		overrides: {
			...NEW,
			approvalStatus: 'approved',
			daysSinceJoined: 730,
			tierId: 'pro-agency-partner',
			influencedRevenue: 41800,
			influencedRevenueSources: { referrals: 21000, purchases: 8000, storeSales: 1280000 },
			partnerManager: true,
			directoryListing: true,
			earnings: 'sample',
		},
	},
	{
		id: 'pro-matching',
		label: 'Pro, new listing',
		overrides: {
			...NEW,
			approvalStatus: 'approved',
			daysSinceJoined: 400,
			tierId: 'pro-agency-partner',
			influencedRevenue: 12400,
			influencedRevenueSources: { referrals: 3000, purchases: 9400, storeSales: 0 },
			directoryListing: true,
			earnings: 'referrals-only',
		},
	},
	{
		id: 'vip',
		label: 'VIP Pro',
		overrides: {
			...NEW,
			approvalStatus: 'approved',
			daysSinceJoined: 1400,
			tierId: 'vip-pro-agency-partner',
			influencedRevenue: 124000,
			influencedRevenueSources: { referrals: 78000, purchases: 21000, storeSales: 2500000 },
			partnerManager: true,
			earnings: 'dropping',
		},
	},
	{
		id: 'premier',
		label: 'Premier',
		overrides: {
			...NEW,
			approvalStatus: 'approved',
			daysSinceJoined: 2100,
			tierId: 'premier-partner',
			influencedRevenue: 312000,
			influencedRevenueSources: { referrals: 190000, purchases: 52000, storeSales: 7000000 },
			partnerManager: true,
			earnings: 'sample',
		},
	},
	{
		id: 'rejected',
		label: 'Rejected',
		overrides: { ...NEW, approvalStatus: 'rejected', daysSinceJoined: 4 },
	},
];

// Signup answers sit beside the scenario: any agency can have told us anything at signup.
const GOALS: [ SignupGoal, string ][] = [
	[ 'more_leads', 'More leads' ],
	[ 'passive_income', 'Recurring revenue' ],
	[ 'better_hosting', 'Better hosting' ],
	[ 'optimize_operations', 'Run things better' ],
	[ 'ai_client_work', 'AI for clients' ],
	[ 'adapt_services', 'Adapt to AI' ],
];
const PRODUCTS: SignupProduct[] = [
	'WordPress.com',
	'WooCommerce',
	'Jetpack',
	'Pressable',
	'WordPress VIP',
];
const SERVICES: [ SignupService, string ][] = [
	[ 'website_design_development', 'Design & build' ],
	[ 'ecommerce_development', 'Ecommerce' ],
	[ 'maintenance_support_plans', 'Care plans' ],
	[ 'digital_strategy_marketing', 'Marketing' ],
	[ 'performance_optimization', 'Performance' ],
	[ 'strategy_consulting', 'Consulting' ],
];

type PersonaId = 'none' | 'leads' | 'stores' | 'hosting' | 'ai' | 'custom';
const PERSONAS: { id: Exclude< PersonaId, 'custom' >; label: string; answers?: SignupAnswers }[] = [
	{ id: 'none', label: 'No answers' },
	{
		id: 'leads',
		label: 'Wants leads',
		answers: {
			goals: [ 'more_leads', 'passive_income' ],
			products: [ 'WordPress.com', 'Jetpack' ],
			services: [ 'website_design_development', 'digital_strategy_marketing' ],
		},
	},
	{
		id: 'stores',
		label: 'Builds stores',
		answers: {
			goals: [ 'passive_income', 'more_leads' ],
			products: [ 'WooCommerce', 'Jetpack' ],
			services: [ 'ecommerce_development', 'maintenance_support_plans' ],
		},
	},
	{
		id: 'hosting',
		label: 'Switching hosts',
		answers: {
			goals: [ 'better_hosting', 'optimize_operations' ],
			products: [ 'Pressable' ],
			services: [ 'maintenance_support_plans', 'performance_optimization' ],
		},
	},
	{
		id: 'ai',
		label: 'Going AI',
		answers: {
			goals: [ 'ai_client_work', 'adapt_services', 'more_leads' ],
			products: [ 'WordPress.com' ],
			services: [ 'strategy_consulting', 'website_design_development' ],
		},
	},
];

const toggleIn = < T, >( list: T[], value: T ) =>
	list.includes( value ) ? list.filter( ( item ) => item !== value ) : [ ...list, value ];

/** A wrap of on/off chips; `ranked` numbers the picks in the order they were made. */
function Chips< T extends string >( {
	label,
	options,
	selected,
	ranked,
	onToggle,
}: {
	label: string;
	options: [ T, string ][];
	selected: T[];
	ranked?: boolean;
	onToggle: ( value: T ) => void;
} ) {
	return (
		<div className="a4a-prototype-controls__field">
			<span>{ label }</span>
			<div className="a4a-prototype-controls__chips">
				{ options.map( ( [ value, text ] ) => {
					const index = selected.indexOf( value );
					return (
						<button
							key={ value }
							type="button"
							aria-pressed={ index >= 0 }
							className={ index >= 0 ? 'is-active' : undefined }
							onClick={ () => onToggle( value ) }
						>
							{ ranked && index >= 0 ? `${ index + 1 }. ${ text }` : text }
						</button>
					);
				} ) }
			</div>
		</div>
	);
}

interface PanelState {
	x: number;
	y: number;
	collapsed: boolean;
	advanced: boolean;
	preset: PresetId;
	overrides: PrototypeOverrides;
	persona?: PersonaId;
	answers?: SignupAnswers;
}

const DEFAULT_STATE: PanelState = {
	x: 16,
	y: 16,
	collapsed: false,
	advanced: false,
	preset: 'real',
	overrides: { news: 'sample' },
};

const WIDTH = 260;

function clampPosition( x: number, y: number ) {
	const maxX = Math.max( 0, window.innerWidth - WIDTH );
	const maxY = Math.max( 0, window.innerHeight - 40 );
	return { x: Math.min( Math.max( 0, x ), maxX ), y: Math.min( Math.max( 0, y ), maxY ) };
}

function readState(): PanelState {
	const stored = readPrototypeControlsRecord() as Partial< PanelState >;
	const state = { ...DEFAULT_STATE, ...stored };
	if ( typeof state.x !== 'number' || typeof state.y !== 'number' ) {
		state.x = DEFAULT_STATE.x;
		state.y = DEFAULT_STATE.y;
	}
	if ( ! state.overrides || typeof state.overrides !== 'object' ) {
		state.overrides = {};
	}
	return { ...state, ...clampPosition( state.x, state.y ) };
}

/** A select whose first option means "use the real value". */
function Choice< T extends string >( {
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: T | undefined;
	options: { value: T; label: string }[];
	onChange: ( value: T | undefined ) => void;
} ) {
	return (
		<label className="a4a-prototype-controls__field">
			<span>{ label }</span>
			<select
				value={ value ?? '' }
				onChange={ ( event ) => onChange( ( event.target.value || undefined ) as T | undefined ) }
			>
				<option value="">Real</option>
				{ options.map( ( option ) => (
					<option key={ option.value } value={ option.value }>
						{ option.label }
					</option>
				) ) }
			</select>
		</label>
	);
}

function NumberField( {
	label,
	value,
	onChange,
}: {
	label: string;
	value: number | undefined;
	onChange: ( value: number | undefined ) => void;
} ) {
	return (
		<label className="a4a-prototype-controls__field">
			<span>{ label }</span>
			<input
				type="number"
				min={ 0 }
				placeholder="Real"
				value={ value ?? '' }
				onChange={ ( event ) =>
					onChange(
						event.target.value === '' ? undefined : Math.max( 0, Number( event.target.value ) )
					)
				}
			/>
		</label>
	);
}

function toggle< T extends string >( value: boolean | undefined, on: T, off: T ): T | undefined {
	if ( value === undefined ) {
		return undefined;
	}
	return value ? on : off;
}
const fromToggle = ( value: 'on' | 'off' | undefined ) =>
	value === undefined ? undefined : value === 'on';

function PrototypeControls() {
	const queryClient = useQueryClient();
	const [ state, setState ] = useState< PanelState >( readState );
	const drag = useRef< { dx: number; dy: number } | null >( null );

	useEffect( () => {
		writePrototypeControlsRecord( state as unknown as Record< string, unknown > );
	}, [ state ] );

	const applyOverrides = useCallback(
		( overrides: PrototypeOverrides, preset: PresetId ) => {
			const next = { ...state, overrides, preset };
			// Write before refetching, so the queries read the new values.
			writePrototypeControlsRecord( next as unknown as Record< string, unknown > );
			setState( next );
			// Reset, not invalidate: a refetch that fails (Real on a test account) would keep the sample data.
			queryClient.resetQueries( { queryKey: [ 'agency' ] } );
			window.dispatchEvent( new Event( PROTOTYPE_CONTROLS_EVENT ) );
		},
		[ queryClient, state ]
	);

	const setAnswers = ( answers: SignupAnswers | undefined, persona: PersonaId ) => {
		setState( ( previous ) => {
			const next = { ...previous, answers, persona };
			writePrototypeControlsRecord( next as unknown as Record< string, unknown > );
			return next;
		} );
		queueMicrotask( () => window.dispatchEvent( new Event( PROTOTYPE_CONTROLS_EVENT ) ) );
	};
	const answers = state.answers ?? { goals: [], products: [], services: [] };

	const setField = < K extends keyof PrototypeOverrides >(
		key: K,
		value: PrototypeOverrides[ K ]
	) => {
		const overrides = { ...state.overrides };
		if ( value === undefined ) {
			delete overrides[ key ];
		} else {
			overrides[ key ] = value;
		}
		applyOverrides( overrides, 'custom' );
	};

	// The role sits beside the scenario: changing it keeps the preset, and presets keep it.
	const setRole = ( role: PrototypeOverrides[ 'role' ] ) => {
		const overrides = { ...state.overrides, role };
		if ( ! role ) {
			delete overrides.role;
		}
		applyOverrides( overrides, state.preset );
	};

	const onPointerDown = ( event: ReactPointerEvent< HTMLDivElement > ) => {
		if ( ( event.target as HTMLElement ).closest( 'button' ) ) {
			return;
		}
		event.currentTarget.setPointerCapture( event.pointerId );
		drag.current = { dx: event.clientX - state.x, dy: event.clientY - state.y };
	};
	const onPointerMove = ( event: ReactPointerEvent< HTMLDivElement > ) => {
		if ( ! drag.current ) {
			return;
		}
		const position = clampPosition(
			event.clientX - drag.current.dx,
			event.clientY - drag.current.dy
		);
		setState( ( previous ) => ( { ...previous, ...position } ) );
	};
	const onPointerUp = ( event: ReactPointerEvent< HTMLDivElement > ) => {
		drag.current = null;
		if ( event.currentTarget.hasPointerCapture( event.pointerId ) ) {
			event.currentTarget.releasePointerCapture( event.pointerId );
		}
	};

	const o = state.overrides;

	return (
		<div
			className="a4a-prototype-controls"
			style={ {
				insetInlineStart: state.x,
				insetBlockStart: state.y,
				width: WIDTH,
				[ '--a4a-prototype-controls-top' as string ]: `${ state.y }px`,
			} }
		>
			<div
				className="a4a-prototype-controls__handle"
				onPointerDown={ onPointerDown }
				onPointerMove={ onPointerMove }
				onPointerUp={ onPointerUp }
			>
				<span>Home scenario</span>
				<button
					type="button"
					aria-expanded={ ! state.collapsed }
					aria-label={
						state.collapsed ? 'Expand prototype controls' : 'Collapse prototype controls'
					}
					onClick={ () =>
						setState( ( previous ) => ( { ...previous, collapsed: ! previous.collapsed } ) )
					}
				>
					{ state.collapsed ? '+' : '−' }
				</button>
			</div>
			{ ! state.collapsed && (
				<div className="a4a-prototype-controls__body">
					<div className="a4a-prototype-controls__segments" role="radiogroup" aria-label="Role">
						{ (
							[
								[ undefined, 'Real' ],
								[ 'owner', 'Owner' ],
								[ 'member', 'Member' ],
							] as const
						 ).map( ( [ value, label ] ) => (
							<button
								key={ label }
								type="button"
								role="radio"
								aria-checked={ o.role === value }
								className={ o.role === value ? 'is-active' : undefined }
								onClick={ () => setRole( value ) }
							>
								{ label }
							</button>
						) ) }
					</div>
					<div className="a4a-prototype-controls__presets" role="radiogroup" aria-label="Scenario">
						{ PRESETS.map( ( preset ) => (
							<button
								key={ preset.id }
								type="button"
								role="radio"
								aria-checked={ state.preset === preset.id }
								className={ state.preset === preset.id ? 'is-active' : undefined }
								onClick={ () => {
									applyOverrides( { ...preset.overrides, role: state.overrides.role }, preset.id );
									if ( preset.opensTour ) {
										window.location.hash = 'onboarding-tour-overview';
									}
								} }
							>
								{ preset.label }
							</button>
						) ) }
					</div>
					<div className="a4a-prototype-controls__label">Signup answers</div>
					<div
						className="a4a-prototype-controls__presets"
						role="radiogroup"
						aria-label="Signup answers"
					>
						{ PERSONAS.map( ( persona ) => (
							<button
								key={ persona.id }
								type="button"
								role="radio"
								aria-checked={ ( state.persona ?? 'none' ) === persona.id }
								className={ ( state.persona ?? 'none' ) === persona.id ? 'is-active' : undefined }
								onClick={ () => setAnswers( persona.answers, persona.id ) }
							>
								{ persona.label }
							</button>
						) ) }
					</div>
					<div className="a4a-prototype-controls__row">
						<button
							type="button"
							className="a4a-prototype-controls__link"
							aria-expanded={ state.advanced }
							onClick={ () =>
								setState( ( previous ) => ( { ...previous, advanced: ! previous.advanced } ) )
							}
						>
							{ state.advanced ? 'Hide advanced' : 'Advanced' }
						</button>
						<button
							type="button"
							className="a4a-prototype-controls__link"
							onClick={ () => applyOverrides( {}, 'real' ) }
						>
							Reset
						</button>
					</div>
					{ state.advanced && (
						<div className="a4a-prototype-controls__fields">
							<Chips
								label="Goals (up to 3, in order)"
								options={ GOALS }
								selected={ answers.goals }
								ranked
								onToggle={ ( goal ) => {
									const goals = toggleIn( answers.goals, goal );
									if ( goals.length <= 3 ) {
										setAnswers( { ...answers, goals }, 'custom' );
									}
								} }
							/>
							<Chips
								label="Products used with clients"
								options={ PRODUCTS.map( ( product ) => [ product, product ] ) }
								selected={ answers.products }
								onToggle={ ( product ) =>
									setAnswers(
										{ ...answers, products: toggleIn( answers.products, product ) },
										'custom'
									)
								}
							/>
							<Chips
								label="Services"
								options={ SERVICES }
								selected={ answers.services }
								onToggle={ ( service ) =>
									setAnswers(
										{ ...answers, services: toggleIn( answers.services, service ) },
										'custom'
									)
								}
							/>
							<Choice
								label="Status"
								value={ o.approvalStatus }
								options={ [
									{ value: 'pending', label: 'Pending' },
									{ value: 'approved', label: 'Approved' },
									{ value: 'rejected', label: 'Rejected' },
								] }
								onChange={ ( value ) => setField( 'approvalStatus', value ) }
							/>
							<NumberField
								label="Days since joining"
								value={ o.daysSinceJoined }
								onChange={ ( value ) => setField( 'daysSinceJoined', value ) }
							/>
							<Choice< AgencyTierId >
								label="Tier"
								value={ o.tierId }
								options={ (
									Object.entries( PROTOTYPE_TIER_LABELS ) as [ AgencyTierId, string ][]
								 ).map( ( [ value, label ] ) => ( { value, label } ) ) }
								onChange={ ( value ) => setField( 'tierId', value ) }
							/>
							<NumberField
								label="Influenced revenue ($)"
								value={ o.influencedRevenue }
								onChange={ ( value ) => setField( 'influencedRevenue', value ) }
							/>
							<Choice
								label="Named partner manager (Pro and up)"
								value={ toggle( o.partnerManager, 'on', 'off' ) }
								options={ [
									{ value: 'on', label: 'Yes' },
									{ value: 'off', label: 'No' },
								] }
								onChange={ ( value ) => setField( 'partnerManager', fromToggle( value ) ) }
							/>
							<Choice
								label="Directory listing"
								value={
									o.directoryListing === 'review'
										? 'review'
										: toggle( o.directoryListing, 'on', 'off' )
								}
								options={ [
									{ value: 'on', label: 'Listed, matching profile empty' },
									{ value: 'review', label: 'Profile in review' },
									{ value: 'off', label: 'Not listed' },
								] }
								onChange={ ( value ) =>
									setField(
										'directoryListing',
										value === 'review' ? 'review' : fromToggle( value )
									)
								}
							/>
							<Choice
								label="Lead matching"
								value={ o.leads }
								options={ [ { value: 'getting' as const, label: 'Getting leads (sample)' } ] }
								onChange={ ( value ) => setField( 'leads', value ) }
							/>
							<Choice
								label="Partner manager check-in"
								value={ o.checkIn }
								options={ [
									{ value: 'none' as const, label: 'Not booked' },
									{ value: 'booked' as const, label: 'Booked' },
									{ value: 'done' as const, label: 'After a check-in' },
								] }
								onChange={ ( value ) => setField( 'checkIn', value ) }
							/>
							<Choice
								label="MCP access"
								value={ o.mcp }
								options={ [
									{ value: 'on' as const, label: 'On' },
									{ value: 'off' as const, label: 'Off' },
								] }
								onChange={ ( value ) => setField( 'mcp', value ) }
							/>
							<Choice
								label="Team invite"
								value={ o.invite }
								options={ [ { value: 'sent' as const, label: 'One sent (sample)' } ] }
								onChange={ ( value ) => setField( 'invite', value ) }
							/>
							<Choice
								label="Free call"
								value={ o.call }
								options={ [
									{ value: 'none' as const, label: 'Not booked' },
									{ value: 'booked' as const, label: 'Booked' },
									{ value: 'done' as const, label: 'Held' },
								] }
								onChange={ ( value ) => setField( 'call', value ) }
							/>
							<Choice
								label="Start earning"
								value={ o.plan }
								options={ [
									{ value: 'none' as const, label: 'Nothing done' },
									{ value: 'half' as const, label: '2 of 4 done' },
									{ value: 'all' as const, label: 'All done' },
								] }
								onChange={ ( value ) => setField( 'plan', value ) }
							/>
							<Choice
								label="News, events and offers"
								value={ o.news }
								options={ [ { value: 'sample' as const, label: 'Sample' } ] }
								onChange={ ( value ) => setField( 'news', value ) }
							/>
							<Choice
								label="Earnings"
								value={ o.earnings }
								options={ [
									{ value: 'none' as const, label: 'None yet' },
									...(
										Object.keys( EARNINGS_SCENARIOS ) as ( keyof typeof EARNINGS_SCENARIOS )[]
									 ).map( ( value ) => ( { value, label: EARNINGS_SCENARIOS[ value ].label } ) ),
								] }
								onChange={ ( value ) => setField( 'earnings', value ) }
							/>
						</div>
					) }
				</div>
			) }
		</div>
	);
}

export default function PrototypeControlsHost() {
	return isPrototypeControlsEnabled() ? <PrototypeControls /> : null;
}
