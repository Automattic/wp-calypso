import { __ } from '@wordpress/i18n';
import { Notice } from '../../../../components/notice';
import SummaryButton from '../../../../components/summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { getRuleTypeDescription, getRuleTypeLabel } from '../../utils/describe-rule';
import { getImpactBadge } from '../../utils/matchers';
import type { EdgeRuleCatalogEntry } from '@automattic/api-core';

export default function ChooseStep( {
	entries,
	onChoose,
}: {
	entries: EdgeRuleCatalogEntry[];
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
		<SummaryButtonList title={ __( 'Rule types' ) } density="low">
			{ entries.map( ( entry ) => (
				<SummaryButton
					key={ entry.rule_key }
					title={ getRuleTypeLabel( entry.rule_key ) }
					description={ getRuleTypeDescription( entry.rule_key, entry.description ) }
					badges={ [ getImpactBadge( entry.risk ) ] }
					onClick={ () => onChoose( entry.rule_key ) }
				/>
			) ) }
		</SummaryButtonList>
	);
}
