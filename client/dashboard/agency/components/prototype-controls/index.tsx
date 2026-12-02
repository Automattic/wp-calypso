/**
 * Development only: a floating panel that shows Home (and the rest of the agency
 * dashboard) as a different agency: under review, new, quiet, earning, Pro,
 * rejected. It only changes what the dashboard reads; nothing is saved to the
 * account. Strings aren't translated on purpose, since this never ships.
 */
import {
	isPrototypeControlsEnabled,
	PROTOTYPE_TIER_LABELS,
	readPrototypeControlsRecord,
	writePrototypeControlsRecord,
} from '@automattic/api-queries';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PROTOTYPE_CONTROLS_EVENT } from './use-prototype-overrides';
import type { AgencyTierId } from '@automattic/api-core';
import type { PrototypeOverrides } from '@automattic/api-queries';
import type { PointerEvent as ReactPointerEvent } from 'react';
import './style.scss';

type PresetId =
	| 'real'
	| 'day-one'
	| 'band-closed'
	| 'approved-new'
	| 'quiet'
	| 'few-sales'
	| 'earning'
	| 'pro'
	| 'pro-matching'
	| 'rejected'
	| 'custom';

const NEW: PrototypeOverrides = {
	daysSinceJoined: 0,
	tierId: 'emerging-partner',
	influencedRevenue: 0,
	partnerManager: false,
	directoryListing: false,
	welcomeBandClosed: false,
	earnings: 'none',
};

const PRESETS: {
	id: Exclude< PresetId, 'custom' >;
	label: string;
	overrides: PrototypeOverrides;
}[] = [
	{ id: 'real', label: 'Real account', overrides: {} },
	{ id: 'day-one', label: 'Day 1, in review', overrides: { ...NEW, approvalStatus: 'pending' } },
	{
		id: 'band-closed',
		label: 'In review, band closed',
		overrides: { ...NEW, approvalStatus: 'pending', daysSinceJoined: 1, welcomeBandClosed: true },
	},
	{
		id: 'approved-new',
		label: 'Approved, week 1',
		overrides: { ...NEW, approvalStatus: 'approved', daysSinceJoined: 2 },
	},
	{
		id: 'quiet',
		label: '3 months, no sales',
		overrides: { ...NEW, approvalStatus: 'approved', daysSinceJoined: 90 },
	},
	{
		id: 'few-sales',
		label: '3 months, a few sales',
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
			earnings: 'partner',
		},
	},
	{
		id: 'pro',
		label: 'Pro, manager',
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
		},
	},
	{
		id: 'rejected',
		label: 'Rejected',
		overrides: { ...NEW, approvalStatus: 'rejected', daysSinceJoined: 4 },
	},
];

interface PanelState {
	x: number;
	y: number;
	collapsed: boolean;
	advanced: boolean;
	preset: PresetId;
	overrides: PrototypeOverrides;
}

const DEFAULT_STATE: PanelState = {
	x: 16,
	y: 16,
	collapsed: false,
	advanced: false,
	preset: 'real',
	overrides: {},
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
			setState( ( previous ) => {
				const next = { ...previous, overrides, preset };
				// Write before refetching, so the queries read the new values.
				writePrototypeControlsRecord( next as unknown as Record< string, unknown > );
				return next;
			} );
			queueMicrotask( () => {
				queryClient.invalidateQueries( { queryKey: [ 'agency' ] } );
				window.dispatchEvent( new Event( PROTOTYPE_CONTROLS_EVENT ) );
			} );
		},
		[ queryClient ]
	);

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
			style={ { insetInlineStart: state.x, insetBlockStart: state.y, width: WIDTH } }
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
								onClick={ () =>
									applyOverrides( { ...preset.overrides, role: state.overrides.role }, preset.id )
								}
							>
								{ preset.label }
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
								value={ toggle( o.directoryListing, 'on', 'off' ) }
								options={ [
									{ value: 'on', label: 'Listed, matching profile empty' },
									{ value: 'off', label: 'Not listed' },
								] }
								onChange={ ( value ) => setField( 'directoryListing', fromToggle( value ) ) }
							/>
							<Choice
								label="Welcome band"
								value={ toggle( o.welcomeBandClosed, 'closed', 'open' ) }
								options={ [
									{ value: 'open', label: 'Not closed' },
									{ value: 'closed', label: 'Closed' },
								] }
								onChange={ ( value ) =>
									setField(
										'welcomeBandClosed',
										value === undefined ? undefined : value === 'closed'
									)
								}
							/>
							<Choice
								label="Earnings"
								value={ o.earnings }
								options={ [
									{ value: 'none', label: 'None yet' },
									{ value: 'few', label: '2 referrals and 1 store' },
									{ value: 'partner', label: '3 referrals and 1 busy store' },
									{ value: 'sample', label: 'Referrals and 3 stores' },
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
