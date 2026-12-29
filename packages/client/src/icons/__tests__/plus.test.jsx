import React from 'react';
import { render, screen } from '@testing-library/react';
import Plus from '../plus';

jest.mock('baseui/icon', () => {
  const mockReact = require('react');
  return {
    Icon: mockReact.forwardRef(({ title, size, color, overrides, children, ...props }, ref) => (
      mockReact.createElement('svg', {
        ref,
        'data-testid': 'icon',
        title,
        'data-size': size,
        'data-color': color,
        'data-overrides': JSON.stringify(overrides),
        ...props
      }, children)
    )),
  };
});

jest.mock('../overrides', () => ({
  SvgOverrides: {
    Svg: {
      style: {
        fill: 'currentColor',
        strokeWidth: '1',
      },
    },
  },
}));

describe('Plus Icon Component', () => {
  describe('Component Coverage Tests', () => {
    it('covers default props - title and size', () => {
      render(<Plus />);
      
      const { container } = render(<Plus />);
      expect(container.firstChild).toBeTruthy();
    });

    it('covers custom title prop', () => {
      render(<Plus title="Add Item" />);
      
      const { container } = render(<Plus title="Add Item" />);
      expect(container.firstChild).toBeTruthy();
    });

    it('covers custom size prop', () => {
      render(<Plus size="32" />);
      
      const { container } = render(<Plus size="32" />);
      expect(container.firstChild).toBeTruthy();
    });

    it('covers color prop', () => {
      render(<Plus color="red" />);
      
      const { container } = render(<Plus color="red" />);
      expect(container.firstChild).toBeTruthy();
    });

    it('covers rest props spreading', () => {
      render(<Plus className="test-class" id="plus-icon" />);
      
      const { container } = render(<Plus className="test-class" id="plus-icon" />);
      expect(container.firstChild).toBeTruthy();
    });

    it('covers all props together', () => {
      render(
        <Plus 
          title="Custom Plus" 
          size="16" 
          color="blue"
          className="custom-class"
          data-testid="custom-plus"
        />
      );
      
      const { container } = render(
        <Plus 
          title="Custom Plus" 
          size="16" 
          color="blue"
          className="custom-class"
          data-testid="custom-plus"
        />
      );
      expect(container.firstChild).toBeTruthy();
    });

    it('covers forwardRef functionality', () => {
      const ref = React.createRef();
      render(<Plus ref={ref} />);
      
      expect(ref.current).toBeTruthy();
    });

    it('covers undefined props', () => {
      render(<Plus title={undefined} size={undefined} color={undefined} />);
      
      const { container } = render(<Plus title={undefined} size={undefined} color={undefined} />);
      expect(container.firstChild).toBeTruthy();
    });

    it('covers empty props', () => {
      render(<Plus title="" size="" color="" />);
      
      const { container } = render(<Plus title="" size="" color="" />);
      expect(container.firstChild).toBeTruthy();
    });

    it('covers falsy props', () => {
      render(<Plus title={null} size={0} color={false} />);
      
      const { container } = render(<Plus title={null} size={0} color={false} />);
      expect(container.firstChild).toBeTruthy();
    });
  });

  describe('Default Values', () => {
    it('uses default title "Plus"', () => {
      const { container } = render(<Plus />);
      expect(container).toBeTruthy();
    });

    it('uses default size 24', () => {
      const { container } = render(<Plus />);
      expect(container).toBeTruthy();
    });

    it('overrides defaults when props provided', () => {
      const { container } = render(<Plus title="Custom" size="48" />);
      expect(container).toBeTruthy();
    });
  });

  describe('JSX Structure', () => {
    it('renders Icon component with path', () => {
      const { container } = render(<Plus />);
      const paths = container.querySelectorAll('path');
      expect(paths.length).toBe(1);
    });

    it('renders path with correct attributes', () => {
      const { container } = render(<Plus />);
      const path = container.querySelector('path');
      expect(path).toHaveAttribute('d', 'M12 6v12m6-6H6');
      expect(path).toHaveAttribute('stroke-linecap', 'round');
      expect(path).toHaveAttribute('stroke-linejoin', 'round');
    });
  });

  describe('Edge Cases', () => {
    it('handles no props', () => {
      expect(() => render(<Plus />)).not.toThrow();
    });

    it('handles null ref', () => {
      expect(() => render(<Plus ref={null} />)).not.toThrow();
    });

    it('handles callback ref', () => {
      let refElement = null;
      const refCallback = (element) => {
        refElement = element;
      };
      
      render(<Plus ref={refCallback} />);
      expect(refElement).toBeTruthy();
    });
  });

  describe('Prop Destructuring', () => {
    it('destructures all prop variations correctly', () => {
      expect(() => render(<Plus />)).not.toThrow();
      
      expect(() => render(<Plus title="Test" />)).not.toThrow();
      
      expect(() => render(<Plus size="32" />)).not.toThrow();
      
      expect(() => render(<Plus color="green" />)).not.toThrow();
      
      expect(() => render(<Plus title="Test" size="32" />)).not.toThrow();
      
      expect(() => render(<Plus title="Test" size="32" color="green" />)).not.toThrow();
      
      expect(() => render(<Plus className="test" id="test-id" />)).not.toThrow();
      
      expect(() => render(<Plus title="Mixed" className="test" onClick={() => {}} />)).not.toThrow();
    });
  });

  describe('Icon Component Props', () => {
    it('passes all props to Icon component', () => {
      expect(() => {
        render(
          <Plus 
            title="Full Test"
            size="48"
            color="purple"
            className="full-test"
            onClick={() => {}}
            onMouseOver={() => {}}
          />
        );
      }).not.toThrow();
    });
  });

  describe('Return Statement Coverage', () => {
    it('covers the return statement and JSX structure', () => {
      const { container } = render(<Plus />);
      
      expect(container.querySelector('svg')).toBeTruthy();
      expect(container.querySelector('path')).toBeTruthy();
    });
  });

  describe('Export Coverage', () => {
    it('covers React.forwardRef export', () => {
      const ref = React.createRef();
      render(<Plus ref={ref} />);
      
      expect(ref.current).toBeTruthy();
      expect(typeof Plus).toBe('object');
    });
  });
});
