import { useState } from 'react';
import SegmentedControl from '.';

function SimplifiedSegmentedControl( {
	options,
	initialSelected = options[ 0 ].value,
	onSelect,
	...props
} ) {
	const [ selected, setSelected ] = useState( initialSelected );

	const renderedOptions = options.map( ( option, index ) => (
		<SegmentedControl.Item
			index={ index }
			key={ index }
			onClick={ () => {
				if ( option.disabled ) {
					return;
				}

				setSelected( option.value );

				if ( typeof onSelect === 'function' ) {
					onSelect( option );
				}
			} }
			path={ option.path }
			selected={ selected === option.value }
			value={ option.value }
			disabled={ option.disabled }
		>
			{ option.label }
		</SegmentedControl.Item>
	) );

	return <SegmentedControl { ...props }>{ renderedOptions }</SegmentedControl>;
}

export default SimplifiedSegmentedControl;
