import { Progress } from '@wordpress/ui';

interface TaskProgressProps {
	label: string;
	value?: number;
}

export function TaskProgress( { label, value }: TaskProgressProps ) {
	return (
		<Progress.Root value={ value ?? null } style={ { width: '100%' } }>
			<Progress.Label>{ label }</Progress.Label>
			<Progress.Track>
				<Progress.Indicator />
			</Progress.Track>
		</Progress.Root>
	);
}
