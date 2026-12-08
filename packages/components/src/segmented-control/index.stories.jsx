/* eslint-disable no-console */
import { useState } from 'react';
import SimplifiedSegmentedControl from './simplified';
import SegmentedControl from './';

export default {
	title: 'Unaudited/SegmentedControl',
	component: SegmentedControl,
	// Storybook's docgen doesn't read `propTypes`, so the component's props are listed here.
	// The demos below only pass `compact` through, so the others have no control.
	argTypes: {
		compact: { control: 'boolean', table: { type: { summary: 'bool' } } },
		className: { control: false, table: { type: { summary: 'string' } } },
		primary: { control: false, table: { type: { summary: 'bool' } } },
		style: { control: false, table: { type: { summary: 'object' } } },
		children: { control: false, type: { required: true }, table: { type: { summary: 'node' } } },
	},
};

export const Default = ( { compact } ) => {
	const [ selected, setSelected ] = useState( 'all' );
	const options = [
		{ value: 'all', label: 'All' },
		{ value: 'unread', label: 'Unread' },
		{ value: 'comments', label: 'Comments' },
		{ value: 'follows', label: 'Follows' },
		{ value: 'likes', label: 'Likes' },
	];
	const controlDemoStyles = { maxWidth: 386 };

	const selectChildSegment = ( childSelected, event ) => {
		event.preventDefault();
		setSelected( childSelected );
		console.log( 'Segmented Control (selected):', childSelected );
	};

	const selectSegment = ( option ) => {
		console.log( 'Segmented Control (selected):', option );
	};

	return (
		<div>
			<h3>Items passed as options prop</h3>

			<SimplifiedSegmentedControl
				options={ options }
				onSelect={ selectSegment }
				style={ controlDemoStyles }
				compact={ compact }
			/>

			<h3 style={ { marginTop: 20 } }>Primary version</h3>

			<SegmentedControl
				selectedText={ selected }
				style={ controlDemoStyles }
				primary
				compact={ compact }
			>
				<SegmentedControl.Item
					selected={ selected === 'all' }
					onClick={ selectChildSegment.bind( this, 'all' ) }
				>
					All
				</SegmentedControl.Item>

				<SegmentedControl.Item
					selected={ selected === 'unread' }
					onClick={ selectChildSegment.bind( this, 'unread' ) }
				>
					Unread
				</SegmentedControl.Item>

				<SegmentedControl.Item
					selected={ selected === 'comments' }
					onClick={ selectChildSegment.bind( this, 'comments' ) }
				>
					Comments
				</SegmentedControl.Item>

				<SegmentedControl.Item
					selected={ selected === 'follows' }
					onClick={ selectChildSegment.bind( this, 'follows' ) }
				>
					Follows
				</SegmentedControl.Item>

				<SegmentedControl.Item
					selected={ selected === 'likes' }
					onClick={ selectChildSegment.bind( this, 'likes' ) }
				>
					Likes
				</SegmentedControl.Item>
			</SegmentedControl>
		</div>
	);
};
