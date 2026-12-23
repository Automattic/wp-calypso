import { __ } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { Notice } from '../../../../components/notice';
import SummaryButton from '../../../../components/summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { getRuleTypeDescription, getRuleTypeLabel } from '../../utils/describe-rule';
import { getImpactBadge } from '../../utils/matchers';
import type { RulePreset } from '../../utils/presets';
import type { EdgeRuleCatalogEntry } from '@automattic/api-core';

// A badge passed as `badges` sits beside the text, or under it when the
// text wraps; inside the description it is always under it.
function renderDescription( description: string, risk: string ) {
	const impact = getImpactBadge( risk );
	return (
		<Stack direction="column" gap="md" align="flex-start" render={ <span /> }>
			<span>{ description }</span>
			<Badge intent={ impact.intent }>{ impact.text }</Badge>
		</Stack>
	);
}

export default function ChooseStep( {
	presets,
	entries,
	onChoosePreset,
	onChoose,
}: {
	presets: RulePreset[];
	entries: EdgeRuleCatalogEntry[];
	onChoosePreset: ( preset: RulePreset ) => void;
	onChoose: ( ruleKey: string ) => void;
} ) {
	if ( entries.length === 0 ) {
		return (
			<Notice variant="error">
				{ __( 'No rule types are available for your site right now. Try again later.' ) }
			</Notice>
		);
	}

	return (
		<Stack direction="column" gap="xl">
			{ presets.length > 0 && (
				<SummaryButtonList title={ __( 'Popular starting points' ) } density="medium-low">
					{ presets.map( ( preset ) => (
						<SummaryButton
							key={ preset.id }
							title={ preset.title }
							description={ renderDescription(
								preset.description,
								entries.find( ( entry ) => entry.rule_key === preset.ruleKey )?.risk ?? ''
							) }
							onClick={ () => onChoosePreset( preset ) }
						/>
					) ) }
				</SummaryButtonList>
			) }
			<SummaryButtonList
				title={ __( 'Build your own' ) }
				description={ __( 'Choose what the rule does, then set what it matches.' ) }
				density="medium-low"
			>
				{ entries.map( ( entry ) => (
					<SummaryButton
						key={ entry.rule_key }
						title={ getRuleTypeLabel( entry.rule_key ) }
						description={ renderDescription(
							getRuleTypeDescription( entry.rule_key, entry.description ),
							entry.risk
						) }
						onClick={ () => onChoose( entry.rule_key ) }
					/>
				) ) }
			</SummaryButtonList>
		</Stack>
	);
}
