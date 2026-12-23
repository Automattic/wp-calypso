import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Notice } from '../../../../components/notice';
import SummaryButton from '../../../../components/summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { getRuleTypeDescription, getRuleTypeLabel } from '../../utils/describe-rule';
import { getImpactBadge } from '../../utils/matchers';
import type { RulePreset } from '../../utils/presets';
import type { EdgeRuleCatalogEntry } from '@automattic/api-core';

function renderTitle( title: string, risk: string ) {
	const impact = getImpactBadge( risk );
	return (
		<Stack gap="sm" align="center" justify="flex-start" wrap="wrap" render={ <span /> }>
			<span>{ title }</span>
			<Badge intent={ impact.intent }>{ impact.text }</Badge>
		</Stack>
	);
}

export default function ChooseStep( {
	presets,
	entries,
	isBuildingOwn,
	onChoosePreset,
	onChoose,
}: {
	presets: RulePreset[];
	entries: EdgeRuleCatalogEntry[];
	/**
	 * Whether the rule being set up is one the visitor chose from “Build your own”.
	 */
	isBuildingOwn: boolean;
	onChoosePreset: ( preset: RulePreset ) => void;
	onChoose: ( ruleKey: string ) => void;
} ) {
	const [ isExpanded, setIsExpanded ] = useState( isBuildingOwn );

	if ( entries.length === 0 ) {
		return (
			<Notice variant="error">
				{ __( 'No rule types are available for your site right now. Try again later.' ) }
			</Notice>
		);
	}

	const hasPresets = presets.length > 0;

	return (
		<Stack direction="column" gap="xl">
			{ hasPresets && (
				<SummaryButtonList title={ __( 'Popular starting points' ) } density="medium-low">
					{ presets.map( ( preset ) => (
						<SummaryButton
							key={ preset.id }
							title={ renderTitle(
								preset.title,
								entries.find( ( entry ) => entry.rule_key === preset.ruleKey )?.risk ?? ''
							) }
							description={ preset.description }
							onClick={ () => onChoosePreset( preset ) }
						/>
					) ) }
				</SummaryButtonList>
			) }
			{ hasPresets && (
				<Stack justify="flex-start">
					<Button
						variant="tertiary"
						aria-expanded={ isExpanded }
						onClick={ () => setIsExpanded( ! isExpanded ) }
						__next40pxDefaultSize
					>
						{ isExpanded ? __( 'Hide rule types' ) : __( 'Build your own rule' ) }
					</Button>
				</Stack>
			) }
			{ ( isExpanded || ! hasPresets ) && (
				<SummaryButtonList
					title={ __( 'Build your own' ) }
					description={ __( 'Choose what the rule does, then set what it matches.' ) }
					density="medium-low"
				>
					{ entries.map( ( entry ) => (
						<SummaryButton
							key={ entry.rule_key }
							title={ renderTitle( getRuleTypeLabel( entry.rule_key ), entry.risk ) }
							description={ getRuleTypeDescription( entry.rule_key, entry.description ) }
							onClick={ () => onChoose( entry.rule_key ) }
						/>
					) ) }
				</SummaryButtonList>
			) }
		</Stack>
	);
}
