import ClipboardButton from 'calypso/components/forms/clipboard-button';
import PopoverMenuItem from './item';

const noop = () => {};

function PopoverMenuItemClipboard( {
	className,
	children,
	text,
	onCopy = noop,
	icon = 'clipboard',
	...rest
} ) {
	return (
		<PopoverMenuItem
			itemComponent={ ClipboardButton }
			className={ className }
			children={ children }
			icon={ icon }
			text={ text }
			onCopy={ onCopy }
			{ ...rest }
		/>
	);
}

export default PopoverMenuItemClipboard;
