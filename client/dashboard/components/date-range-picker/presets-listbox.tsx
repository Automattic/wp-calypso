import { Button, Composite, VisuallyHidden } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { presetDefs } from './utils';
import type { PresetId } from './utils';

type PresetsListboxProps = {
	labelId: string;
	activePresetId?: PresetId;
	onSelect: ( id: PresetId ) => void;
	compositeActiveId: string | null;
	setCompositeActiveId: ( id: string | null ) => void;
};

export function PresetsListbox( {
	labelId,
	activePresetId,
	onSelect,
	compositeActiveId,
	setCompositeActiveId,
}: PresetsListboxProps ) {
	const items: ReadonlyArray< { id: PresetId; label: string } > = [
		...presetDefs,
		{ id: 'custom' as const, label: __( 'Custom' ) },
	];

	return (
		<Stack
			direction="column"
			gap="xs"
			align="stretch"
			justify="flex-start"
			className="daterange-presets"
		>
			<VisuallyHidden id={ labelId }>{ __( 'Date range presets' ) }</VisuallyHidden>
			<Composite
				aria-labelledby={ labelId }
				activeId={ compositeActiveId ?? undefined }
				setActiveId={ ( id: string | null | undefined ) => setCompositeActiveId( id ?? null ) }
				focusLoop
				virtualFocus
				role="listbox"
			>
				<Stack direction="column" gap="xs" align="stretch" justify="flex-start">
					{ items.map( ( preset ) => {
						const isSelected = activePresetId === preset.id;
						return (
							<Composite.Item
								key={ preset.id }
								id={ preset.id }
								render={ <Button size="compact" variant={ isSelected ? 'primary' : undefined } /> }
								onClick={ () => onSelect( preset.id ) }
								role="option"
								aria-selected={ isSelected || undefined }
								className="preset-listbox__item"
							>
								{ preset.label }
							</Composite.Item>
						);
					} ) }
				</Stack>
			</Composite>
		</Stack>
	);
}
