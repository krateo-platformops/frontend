import styles from './menuTrigger.module.css'

/** The class of a small icon button that opens a menu: 24 by 24 px, the smallest target a pointer needs, in the room of antd's small button. */
export const menuTriggerClass = styles.trigger

/** How far, px, the button reaches past the room of antd's small button on each side (`margin` in menuTrigger.module.css). */
export const menuTriggerOverhang = (controlHeightSM: number): number => Math.max(0, 24 - controlHeightSM) / 2
