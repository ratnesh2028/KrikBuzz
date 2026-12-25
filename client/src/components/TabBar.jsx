export default function TabBar({
  tabs, selected, onSelect, idPrefix, label, panelId, mobile = false, className = '',
}) {
  const panelFor = (id) => (typeof panelId === 'function' ? panelId(id) : panelId);

  function handleKeyDown(event, index) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    const next = tabs[nextIndex];
    onSelect(next.id);
    window.requestAnimationFrame(() => {
      document.getElementById(`tab-${idPrefix}-${next.id}`)?.focus();
    });
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`panel flex ${mobile ? 'tabbar-mobile' : ''} ${className}`}
    >
      {tabs.map((tab, index) => {
        const isSelected = tab.id === selected;
        return (
          <button
            key={tab.id}
            id={`tab-${idPrefix}-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={panelFor(tab.id)}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className="tab flex items-center justify-center whitespace-nowrap"
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
