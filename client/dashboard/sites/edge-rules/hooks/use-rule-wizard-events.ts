import { useEvent } from '@wordpress/compose';
import { useEffect, useRef } from 'react';
import { useRecordEdgeRulesEvent } from './use-record-edge-rules-event';

const STEP_NAMES: Record< number, string > = { 1: 'choose', 2: 'setup', 3: 'review' };

/**
 * Records the wizard's funnel: started, each step the first time it's reached, and abandoned.
 *
 * Abandoned means left without saving, whether by Cancel, another link, the browser's Back
 * button, or closing or reloading the tab. Leaving while a save is in progress doesn't count.
 */
export function useRuleWizardEvents( {
	siteId,
	isEditing,
	step,
	ruleKey,
	presetId,
	isSavingOrSaved,
}: {
	siteId: number;
	isEditing: boolean;
	step: number;
	ruleKey: string;
	presetId: string | null;
	isSavingOrSaved: boolean;
} ) {
	const recordEvent = useRecordEdgeRulesEvent( siteId );
	const reachedSteps = useRef( new Set< number >() );
	const isAbandoned = useRef( false );

	const recordWizardEvent = useEvent( ( eventName: string, withStep = true ) =>
		recordEvent( eventName, {
			mode: isEditing ? 'edit' : 'add',
			step: withStep ? STEP_NAMES[ step ] : undefined,
			rule_key: ruleKey || undefined,
			preset: presetId ?? undefined,
		} )
	);

	const recordAbandoned = useEvent( () => {
		if ( isSavingOrSaved || isAbandoned.current ) {
			return;
		}
		isAbandoned.current = true;
		recordWizardEvent( 'calypso_dashboard_edge_rules_wizard_abandoned' );
	} );

	useEffect( () => {
		recordWizardEvent( 'calypso_dashboard_edge_rules_wizard_started', false );
		window.addEventListener( 'pagehide', recordAbandoned );
		return () => {
			window.removeEventListener( 'pagehide', recordAbandoned );
			recordAbandoned();
		};
	}, [ recordWizardEvent, recordAbandoned ] );

	useEffect( () => {
		if ( reachedSteps.current.has( step ) ) {
			return;
		}
		reachedSteps.current.add( step );
		recordWizardEvent( 'calypso_dashboard_edge_rules_wizard_step_reached' );
	}, [ step, recordWizardEvent ] );
}
