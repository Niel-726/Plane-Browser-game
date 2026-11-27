import { Component } from 'react'

export default class ModelAssetBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    console.error('Unable to load 3D model asset.', error)
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}
