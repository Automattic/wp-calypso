import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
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
		<SummaryButtonList density="medium-low">
			{ entries.map( ( entry ) => {
				const impact = getImpactBadge( entry.risk );
				// A badge passed as `badges` sits beside the text, or under it when the
				// text wraps; inside the description it is always under it.
				return (
					<SummaryButton
						key={ entry.rule_key }
						title={ getRuleTypeLabel( entry.rule_key ) }
						description={
							<VStack as="span" spacing={ 3 } alignment="flex-start">
								<span>{ getRuleTypeDescription( entry.rule_key, entry.description ) }</span>
								<Badge intent={ impact.intent }>{ impact.text }</Badge>
							</VStack>
						}
						onClick={ () => onChoose( entry.rule_key ) }
					/>
				);
			} ) }
		</SummaryButtonList>
	);
}
