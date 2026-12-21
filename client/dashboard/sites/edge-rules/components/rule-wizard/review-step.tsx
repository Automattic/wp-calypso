import { TextareaControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Notice } from '../../../../components/notice';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import type { ReactNode } from 'react';

export default function ReviewStep( {
	sentence,
	scopeLabel,
	warnings,
	lockoutWarning,
	description,
	disabled,
	onDescriptionChange,
}: {
	sentence: string;
	scopeLabel: string;
	warnings: string[];
	lockoutWarning?: ReactNode;
	description: string;
	disabled?: boolean;
	onDescriptionChange: ( description: string ) => void;
} ) {
	return (
		<Stack direction="column" gap="xl">
			<Stack direction="column" gap="sm">
				<SectionHeader title={ __( 'What this rule does' ) } level={ 3 } />
				<Text size={ 15 } weight={ 500 }>
					{ sentence }
				</Text>
				<Text variant="muted">{ scopeLabel }</Text>
			</Stack>
			{ warnings.length > 0 && (
				<Notice variant="warning">
					<Stack direction="column" gap="xs">
						{ warnings.map( ( warning ) => (
							<span key={ warning }>{ warning }</span>
						) ) }
					</Stack>
				</Notice>
			) }
			{ lockoutWarning }
			<TextareaControl
				label={ __( 'Why are you adding this rule? (optional)' ) }
				help={ __( 'A note for you and your team, shown next to the rule.' ) }
				value={ description }
				disabled={ disabled }
				onChange={ onDescriptionChange }
				__nextHasNoMarginBottom
			/>
		</Stack>
	);
}
