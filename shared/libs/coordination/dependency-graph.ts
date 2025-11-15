import {
  DependencyGraph,
  DependencyNode,
  DependencyEdge,
  AgentMetadata,
} from './types';

/**
 * Manages dependencies between agents
 */
export class DependencyGraphManager {
  private graph: DependencyGraph;

  constructor() {
    this.graph = {
      nodes: new Map(),
      edges: [],
    };
  }

  /**
   * Add an agent to the dependency graph
   */
  addAgent(metadata: AgentMetadata): void {
    const node: DependencyNode = {
      agentId: metadata.id,
      metadata,
      status: 'healthy',
      lastHealthCheck: new Date(),
    };
    this.graph.nodes.set(metadata.id, node);
  }

  /**
   * Remove an agent from the dependency graph
   */
  removeAgent(agentId: string): void {
    this.graph.nodes.delete(agentId);
    this.graph.edges = this.graph.edges.filter(
      (edge) => edge.from !== agentId && edge.to !== agentId
    );
  }

  /**
   * Add a dependency between two agents
   */
  addDependency(edge: DependencyEdge): void {
    if (!this.graph.nodes.has(edge.from)) {
      throw new Error(`Agent ${edge.from} not found in graph`);
    }
    if (!this.graph.nodes.has(edge.to)) {
      throw new Error(`Agent ${edge.to} not found in graph`);
    }

    // Check for circular dependencies
    if (this.wouldCreateCycle(edge)) {
      throw new Error(
        `Adding dependency from ${edge.from} to ${edge.to} would create a circular dependency`
      );
    }

    this.graph.edges.push(edge);
  }

  /**
   * Remove a dependency between two agents
   */
  removeDependency(from: string, to: string): void {
    this.graph.edges = this.graph.edges.filter(
      (edge) => !(edge.from === from && edge.to === to)
    );
  }

  /**
   * Get all dependencies of an agent
   */
  getDependencies(agentId: string): DependencyEdge[] {
    return this.graph.edges.filter((edge) => edge.from === agentId);
  }

  /**
   * Get all dependents of an agent (agents that depend on this one)
   */
  getDependents(agentId: string): DependencyEdge[] {
    return this.graph.edges.filter((edge) => edge.to === agentId);
  }

  /**
   * Get the topological sort order for agent startup
   */
  getStartupOrder(): string[] {
    const visited = new Set<string>();
    const stack: string[] = [];

    const visit = (agentId: string) => {
      if (visited.has(agentId)) return;
      visited.add(agentId);

      const dependencies = this.getDependencies(agentId);
      for (const dep of dependencies) {
        visit(dep.to);
      }

      stack.push(agentId);
    };

    for (const agentId of this.graph.nodes.keys()) {
      visit(agentId);
    }

    return stack.reverse();
  }

  /**
   * Get the shutdown order (reverse of startup)
   */
  getShutdownOrder(): string[] {
    return this.getStartupOrder().reverse();
  }

  /**
   * Check if adding an edge would create a cycle
   */
  private wouldCreateCycle(newEdge: DependencyEdge): boolean {
    const tempEdges = [...this.graph.edges, newEdge];
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    const hasCycle = (agentId: string): boolean => {
      visited.add(agentId);
      recursionStack.add(agentId);

      const dependencies = tempEdges.filter((edge) => edge.from === agentId);
      for (const dep of dependencies) {
        if (!visited.has(dep.to)) {
          if (hasCycle(dep.to)) return true;
        } else if (recursionStack.has(dep.to)) {
          return true;
        }
      }

      recursionStack.delete(agentId);
      return false;
    };

    for (const agentId of this.graph.nodes.keys()) {
      if (!visited.has(agentId)) {
        if (hasCycle(agentId)) return true;
      }
    }

    return false;
  }

  /**
   * Update agent health status
   */
  updateAgentStatus(
    agentId: string,
    status: 'healthy' | 'degraded' | 'down'
  ): void {
    const node = this.graph.nodes.get(agentId);
    if (!node) {
      throw new Error(`Agent ${agentId} not found in graph`);
    }
    node.status = status;
    node.lastHealthCheck = new Date();
  }

  /**
   * Get agents that are affected by a failed agent
   */
  getAffectedAgents(agentId: string): string[] {
    const affected = new Set<string>();

    const visit = (id: string) => {
      const dependents = this.getDependents(id);
      for (const dep of dependents) {
        if (!affected.has(dep.from)) {
          affected.add(dep.from);
          visit(dep.from);
        }
      }
    };

    visit(agentId);
    return Array.from(affected);
  }

  /**
   * Get critical path (longest path through dependencies)
   */
  getCriticalPath(): string[] {
    const paths: string[][] = [];
    const visited = new Set<string>();

    const dfs = (agentId: string, path: string[]) => {
      path.push(agentId);
      visited.add(agentId);

      const dependencies = this.getDependencies(agentId);
      if (dependencies.length === 0) {
        paths.push([...path]);
      } else {
        for (const dep of dependencies) {
          if (!visited.has(dep.to)) {
            dfs(dep.to, path);
          }
        }
      }

      path.pop();
      visited.delete(agentId);
    };

    for (const agentId of this.graph.nodes.keys()) {
      if (this.getDependents(agentId).length === 0) {
        dfs(agentId, []);
      }
    }

    return paths.reduce((longest, current) =>
      current.length > longest.length ? current : longest
    , []);
  }

  /**
   * Export graph for visualization
   */
  export(): { nodes: DependencyNode[]; edges: DependencyEdge[] } {
    return {
      nodes: Array.from(this.graph.nodes.values()),
      edges: this.graph.edges,
    };
  }

  /**
   * Get graph statistics
   */
  getStats() {
    return {
      totalAgents: this.graph.nodes.size,
      totalDependencies: this.graph.edges.length,
      healthyAgents: Array.from(this.graph.nodes.values()).filter(
        (n) => n.status === 'healthy'
      ).length,
      degradedAgents: Array.from(this.graph.nodes.values()).filter(
        (n) => n.status === 'degraded'
      ).length,
      downAgents: Array.from(this.graph.nodes.values()).filter(
        (n) => n.status === 'down'
      ).length,
      criticalPathLength: this.getCriticalPath().length,
    };
  }
}
