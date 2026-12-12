function initializeOnce(initialize) {
  let initialization;
  return () => {
    if (!initialization) {
      initialization = initialize().catch(error => {
        initialization = undefined;
        throw error;
      });
    }
    return initialization;
  };
}

module.exports = initializeOnce;
